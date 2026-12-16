# -*- coding: utf-8 -*-
"""
wb_sessions.py — 列出 WorkBuddy 的对话（任务）列表，供 Mouth is all you need「选择对话」使用。
读的是 ~/.workbuddy/workbuddy.db 的 sessions 表（只读打开，不影响正在运行的客户端）。
输出一行 JSON: {"ok": true, "sessions": [{"id","title","project","cwd","updated_at","automation"}]}
用法: python wb_sessions.py [--limit 60] [--all]
  --all 包含定时任务自动产生的运行记录（默认排除）
"""
import sys, os, json, sqlite3, shutil, tempfile

DB = os.path.join(os.path.expanduser("~"), ".workbuddy", "workbuddy.db")


def project_label(cwd):
    """把工作目录换算成短标签：临时工作区→WorkBuddy，其余取末级目录名。"""
    if not cwd:
        return ""
    p = cwd.replace("\\", "/").rstrip("/")
    home = os.path.expanduser("~").replace("\\", "/").rstrip("/")
    low = p.lower()
    if low.startswith(home.lower() + "/workbuddy/") or low == home.lower() + "/workbuddy":
        return "WorkBuddy"
    name = p.split("/")[-1] or p
    return name[:24]


def load(limit, include_all):
    if not os.path.isfile(DB):
        return {"ok": False, "error": "db_not_found", "sessions": []}
    uri = "file:" + DB.replace("\\", "/") + "?mode=ro"
    con = None
    try:
        con = sqlite3.connect(uri, uri=True, timeout=1.5)
    except Exception:
        # 极端情况下只读打不开（被独占），复制一份再读
        try:
            tmp = os.path.join(tempfile.gettempdir(), "wb_sessions_copy.db")
            for ext in ("", "-wal", "-shm"):
                if os.path.exists(DB + ext):
                    shutil.copy2(DB + ext, tmp + ext)
            con = sqlite3.connect(tmp, timeout=1.5)
        except Exception as e:
            return {"ok": False, "error": "db_open_failed: %r" % (e,), "sessions": []}
    try:
        con.row_factory = sqlite3.Row
        cur = con.cursor()
        where = "deleted_at IS NULL"
        if not include_all:
            where += " AND (is_background_automation IS NULL OR is_background_automation = 0)"
        rows = cur.execute(
            "SELECT id, title, custom_title, cwd, updated_at, is_background_automation "
            "FROM sessions WHERE " + where + " ORDER BY updated_at DESC LIMIT ?",
            (int(limit),),
        ).fetchall()
        out = []
        for r in rows:
            title = (r["custom_title"] or r["title"] or "").strip() or "（未命名对话）"
            out.append({
                "id": r["id"],
                "title": title,
                "project": project_label(r["cwd"] or ""),
                "cwd": r["cwd"] or "",
                "updated_at": int(r["updated_at"] or 0),
                "automation": bool(r["is_background_automation"]),
            })
        return {"ok": True, "sessions": out}
    except Exception as e:
        return {"ok": False, "error": repr(e), "sessions": []}
    finally:
        try:
            con.close()
        except Exception:
            pass


def main():
    limit = 60
    include_all = "--all" in sys.argv
    for a in sys.argv[1:]:
        if a.startswith("--limit="):
            try:
                limit = max(1, min(300, int(a.split("=", 1)[1])))
            except ValueError:
                pass
    print(json.dumps(load(limit, include_all), ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(json.dumps({"ok": False, "error": repr(e), "sessions": []}, ensure_ascii=False))
