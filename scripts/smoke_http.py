"""Exercise the live API. Run against a disposable CodeArena database."""
from http.cookiejar import CookieJar
import json
import os
import urllib.error
import urllib.request
import uuid

BASE = os.getenv("ARENA_BASE_URL", "http://localhost:3000").rstrip("/")

def client():
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))

def request(opener, path, code=200, method="GET", body=None):
    headers = {"X-CodeArena": "web"}
    data = None if body is None else json.dumps(body).encode()
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(BASE + "/api/v1" + path, data=data, headers=headers, method=method)
    try:
        response = opener.open(req, timeout=12)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        payload = response.read()
        if response.status != code:
            raise AssertionError(f"{method} {path}: got {response.status}, expected {code}. {payload!r}")
        return json.loads(payload) if payload else None

def main():
    user = client()
    visitor = client()
    tag = "smoke_" + uuid.uuid4().hex[:12]
    identity = {"username": tag, "email": f"{tag}@example.test", "password": "smoke-only-022!"}
    problem = request(visitor, "/problems/signal-pair")
    assert len(request(visitor, "/problems?size=100")) == 100
    assert request(visitor, "/site-status")["judgeEnabled"] is False
    assert len(problem["examples"]) == 1 and "tests" not in problem and "reference" not in problem
    request(visitor, "/users/me", 401)
    request(user, "/auth/register", 201, "POST", identity)
    try:
        account = request(user, "/users/me")
        assert account["username"] == tag
        request(user, "/auth/refresh", 204, "POST")
        request(user, "/problems/signal-pair/bookmark", 204, "PUT")
        assert request(user, "/problems/bookmarks") == ["signal-pair"]
        request(user, "/problems/signal-pair/drafts", 204, "PUT", {"language": "python", "source": "print(2)"})
        assert request(user, "/problems/signal-pair/drafts/python")["source"] == "print(2)"
        assert request(user, "/problems/drafts/recent")["slug"] == "signal-pair"
        my_list = request(user, "/study-lists", 201, "POST", {"name":"Revision set"})
        list_path = f"/study-lists/{my_list['id']}/items"
        request(user, list_path + "/signal-pair", 204, "PUT", {"notes":"Check repeated values"})
        assert request(user, list_path)[0]["notes"] == "Check repeated values"
        request(visitor, list_path, 401)
        assert request(user, "/analytics")["submissions"] == 0
        assert request(user, "/submissions") == []
        request(user, "/admin/summary", 403)
        for language, status in (("c", 503), ("cpp", 503), ("java", 503), ("python", 503), ("javascript", 400)):
            request(user, "/submissions", status, "POST", {"slug":"signal-pair", "mode":"RUN", "source":"fixture", "language":language, "requestId":str(uuid.uuid4())})
        post = request(user, "/discussions", 201, "POST", {"title":"Smoke test", "body":"Testing disposable discussion.", "problem":"signal-pair"})
        url = "/discussions/" + post["id"]
        request(user, url + "/comments", 204, "POST", {"body":"Smoke test comment."})
        request(user, url + "/vote", 204, "POST")
        assert request(visitor, url)["votes"] == 1
        assert request(visitor, url)["replies"][0]["username"] == tag
        request(user, "/auth/logout", 204, "POST")
        request(user, "/users/me", 401)
        request(user, "/auth/login", 200, "POST", identity)
        request(user, "/users/me", 200, "PATCH", {"bio":"Smoke test", "publicProfile":False})
        request(visitor, "/users/public/" + tag, 404)
    finally:
        request(user, "/users/me", 204, "DELETE", identity)
    request(user, "/users/me", 401)
    print("Live API smoke checks passed.")

if __name__ == "__main__":
    main()
