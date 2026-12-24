"""Codex Cloud client. No third-party packages. No credentials in arguments."""
import json
import os
import subprocess
import sys
import uuid

ENDPOINT = "https://huimgafdsyjyvfedzsxe.supabase.co/rest/v1/rpc/studio_exchange"
PUBLIC_KEY = "sb_publishable_28hFDZyh59ZCYAGTyx5uJQ_oKvnak-d"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def is_id(value):
    try:
        return str(uuid.UUID(str(value))) == value
    except ValueError:
        return False


def validate(action, data):
    require(action in ("check", "submit", "claim", "release"), "Use check, submit, claim or release")
    require(isinstance(data, dict), "Expected a JSON object")
    if action in ("claim", "check"):
        require(not data, "No input expected")
        return
    if "job" in data or action == "release":
        require(is_id(data.get("job")), "Expected job UUID")
    if action == "release":
        require(set(data) == {"job"}, "Expected only job")
        return
    require(set(data) <= {"id", "title", "kind", "topic", "body", "prompt", "link", "job"}, "Unknown field")
    require(all(isinstance(v, str) for v in data.values()), "Fields must be strings")
    require(is_id(data.get("id")), "Provide a fixed UUID per work, reuse it for retries")
    require(1 <= len(data.get("title", "").strip()) <= 180, "Invalid title")
    require(len(data.get("topic", "")) <= 100 and len(data.get("prompt","").encode()) <= 100000, "Topic or prompt too long")
    if data.get("kind") == "文章":
        require(data.get("body","").strip() and len(data["body"].encode()) <= 2000000, "Invalid article")
    else:
        require(data.get("kind") in ("图片", "视频") and data.get("link","").startswith("https://"), "Expected media HTTPS link")


def send(action, data):
    validate(action, data)
    token = os.environ.get("STUDIO_TOKEN", "")
    require(token, "STUDIO_TOKEN 未配置。请在云端环境设置里添加专用网络密钥，不要发到聊天。")
    request = json.dumps({"secret": token, "action": "verify" if action == "check" else action,
                          "payload": data}, ensure_ascii=False).encode()
    env = os.environ.copy()
    env.pop("STUDIO_TOKEN", None)
    proc = subprocess.run(["curl", "-q", "-s", "--proto", "=https", "--max-time", "30",
                           "-H", "Content-Type: application/json", "-H", "apikey: " + PUBLIC_KEY,
                           "--data-binary", "@-", "-w", "\\n%{http_code}", ENDPOINT],
                          input=request, capture_output=True, env=env, timeout=35)
    require(proc.returncode == 0, "Network error. Check the allowed host and proxy. Do not blindly repeat claim.")
    body, _, status = proc.stdout.rpartition(b"\n")
    reply = json.loads(body)
    require(isinstance(reply, dict), "Unexpected response")
    if action == "check" and status == b"400" and reply.get("code") == "P0001" and reply.get("message") == "Unknown action":
        # The server validates the agent before rejecting the read-only probe.
        return {"verified": True}
    require(reply.get("message") != "Invalid agent", "令牌未通过验证。检查网络密钥及其域名，勿输出密钥。")
    require(status == b"200" and action != "check", "API rejected request: HTTP " + status.decode("ascii"))
    if action == "submit":
        require(reply in ({"created": data["id"]}, {"duplicate": data["id"]}), "Unconfirmed submission")
    elif action == "claim":
        require(not reply or (is_id(reply.get("id")) and set(reply) == {"id","title","topic","prompt"}), "Unexpected task")
    else:
        require(reply == {"released": data["job"]}, "Unconfirmed release")
    return reply


if __name__ == "__main__":
    try:
        op = sys.argv[1] if len(sys.argv) == 2 else ""
        data = json.load(sys.stdin.buffer) if op in ("submit", "release") else {}
        print(json.dumps(send(op, data), ensure_ascii=False))
    except (json.JSONDecodeError, UnicodeError, OSError, subprocess.TimeoutExpired):
        sys.exit("Network or JSON error. Confirm task status before retrying.")
    except ValueError as err:
        sys.exit(str(err))
