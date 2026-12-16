# -*- coding: utf-8 -*-
"""agy_sessions.py — 只读读取 Antigravity(Gemini) 本地会话索引，输出对话列表。
用法: python agy_sessions.py [--limit=80]
输出: 一行 JSON {"ok":true,"sessions":[{id,title,project,updated_at,query}]}
"""
import os, sys, json, sqlite3, datetime, re, shutil, tempfile


def parse_ts(s):
    if not s:
        return 0
    s = str(s).strip()
    # 兼容 7 位小数秒，如 2026-12-16 07:06:29.6237647+00:00
    m = re.match(r"^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?(.*)$", s)
    if not m:
        return 0
    frac = (m.group(3) or "")[:6].ljust(6, "0")
    tz = (m.group(4) or "").strip()
    if tz in ("", "Z", "z"):
        tz = "+00:00"
    try:
        dt = datetime.datetime.fromisoformat(f"{m.group(1)}T{m.group(2)}.{frac}{tz}")
        return int(dt.timestamp() * 1000)
    except Exception:
        return 0


def clean(s, n):
    return re.sub(r"\s+", " ", str(s or "")).strip()[:n]


def main():
    limit = 80
    for a in sys.argv[1:]:
        if a.startswith("--limit="):
            try:
                limit = int(a.split("=", 1)[1])
            except Exception:
                pass
    out = {"ok": True, "sessions": []}
    db = os.path.join(os.path.expanduser("~"), ".gemini", "antigravity", "conversation_summaries.db")
    tmp = None
    try:
        if not os.path.isfile(db):
            out = {"ok": True, "sessions": []}
        else:
            con = None
            try:
                con = sqlite3.connect("file:" + db.replace("\\", "/") + "?mode=ro", uri=True, timeout=2)
                con.execute("select 1 from conversation_summaries limit 1")
            except Exception:
                # 被写锁占用时退回复制一份只读副本
                try:
                    if con:
                        con.close()
                except Exception:
                    pass
                tmpdir = tempfile.mkdtemp(prefix="vh_agy_")
                tmp = os.path.join(tmpdir, "summaries.db")
                shutil.copyfile(db, tmp)
                for ext in ("-wal", "-shm"):
                    if os.path.isfile(db + ext):
                        shutil.copyfile(db + ext, tmp + ext)
                con = sqlite3.connect(tmp)
            cur = con.cursor()
            rows = cur.execute(
                """select conversation_id, coalesce(title,''), coalesce(preview,''),
                          coalesce(last_modified_time,''), coalesce(project_id,''),
                          coalesce(parent_conversation_id,''), coalesce(nesting_depth,0)
                   from conversation_summaries
                   order by last_modified_time desc limit ?""",
                (limit * 2,),
            ).fetchall()
            con.close()
            for cid, title, preview, lm, pid, parent, depth in rows:
                if depth and int(depth) > 0:
                    continue
                if parent:
                    continue
                first_line = clean(preview, 200)
                disp = clean(title, 80) or first_line
                if not disp:
                    continue
                # 选择器里按标题/摘要搜索：取一段稳定的子串
                query = clean(title, 40) or first_line[:24]
                project = "" if pid in ("", "outside-of-project") else pid[:8]
                out["sessions"].append({
                    "id": cid,
                    "title": disp,
                    "project": project,
                    "updated_at": parse_ts(lm),
                    "query": query,
                })
                if len(out["sessions"]) >= limit:
                    break
    except Exception as e:
        out = {"ok": False, "error": repr(e), "sessions": []}
    finally:
        if tmp:
            try:
                shutil.rmtree(os.path.dirname(tmp), ignore_errors=True)
            except Exception:
                pass
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    main()
