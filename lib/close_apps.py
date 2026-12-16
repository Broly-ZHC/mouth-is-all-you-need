# -*- coding: utf-8 -*-
"""
close_apps.py — 关闭指定的本机客户端进程：
  先向该进程的主窗口发 WM_CLOSE 让它正常退出（保存状态），
  等 2 秒还在的话再 taskkill /T /F 强制结束进程树。
用法: python close_apps.py '["Doubao.exe","Antigravity.exe"]'
输出: 一行 JSON {"results":[{"proc":"Doubao.exe","method":"close|kill|none|failed","was_running":true}]}
"""
import sys, os, json, time, subprocess
import ctypes
import ctypes.wintypes as wt

u = ctypes.windll.user32
k = ctypes.windll.kernel32

try:
    u.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
except Exception:
    try:
        u.SetProcessDPIAware()
    except Exception:
        pass

u.GetWindow.restype = wt.HWND
u.GetWindow.argtypes = [wt.HWND, wt.UINT]
u.IsWindowVisible.argtypes = [wt.HWND]
u.GetWindowTextLengthW.argtypes = [wt.HWND]
u.PostMessageW.argtypes = [wt.HWND, wt.UINT, wt.WPARAM, wt.LPARAM]
k.OpenProcess.restype = wt.HANDLE
k.CloseHandle.argtypes = [wt.HANDLE]
k.CreateToolhelp32Snapshot.restype = ctypes.c_void_p
k.CreateToolhelp32Snapshot.argtypes = [wt.DWORD, wt.DWORD]

WM_CLOSE = 0x0010


def exe_path(pid):
    h = k.OpenProcess(0x1000, False, pid)
    if not h:
        return ""
    buf = ctypes.create_unicode_buffer(520)
    size = wt.DWORD(520)
    ok = k.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(size))
    k.CloseHandle(h)
    return buf.value if ok else ""


class PROCESSENTRY32W(ctypes.Structure):
    _fields_ = [("dwSize", wt.DWORD), ("cntUsage", wt.DWORD), ("th32ProcessID", wt.DWORD),
                ("th32DefaultHeapID", ctypes.c_void_p), ("th32ModuleID", wt.DWORD),
                ("cntThreads", wt.DWORD), ("th32ParentProcessID", wt.DWORD),
                ("pcPriClassBase", ctypes.c_long), ("dwFlags", wt.DWORD),
                ("szExeFile", wt.WCHAR * 260)]


def process_exists(proc):
    target = os.path.basename(proc).lower()
    snap = k.CreateToolhelp32Snapshot(0x00000002, 0)
    if not snap or snap == ctypes.c_void_p(-1).value:
        return False
    pe = PROCESSENTRY32W()
    pe.dwSize = ctypes.sizeof(pe)
    ok = k.Process32FirstW(ctypes.c_void_p(snap), ctypes.byref(pe))
    found = False
    while ok:
        if pe.szExeFile.lower() == target:
            found = True
            break
        ok = k.Process32NextW(ctypes.c_void_p(snap), ctypes.byref(pe))
    k.CloseHandle(ctypes.c_void_p(snap))
    return found


def windows_of(proc):
    target = os.path.basename(proc).lower()
    res = []
    EnumProc = ctypes.WINFUNCTYPE(ctypes.c_bool, wt.HWND, wt.LPARAM)

    def cb(h, _):
        if not u.IsWindowVisible(h):
            return True
        pid = wt.DWORD()
        u.GetWindowThreadProcessId(h, ctypes.byref(pid))
        if os.path.basename(exe_path(pid.value)).lower() != target:
            return True
        if u.GetWindow(h, 4):  # 附属/工具窗口跳过
            return True
        if u.GetWindowTextLengthW(h) <= 0:
            return True
        res.append(h)
        return True

    u.EnumWindows(EnumProc(cb), 0)
    return res


def close_one(proc):
    res = {"proc": proc, "method": "none", "was_running": False}
    if not process_exists(proc):
        return res
    res["was_running"] = True

    # 1) 礼貌关闭：向所有主窗口发 WM_CLOSE
    hs = windows_of(proc)
    for h in hs:
        try:
            u.PostMessageW(h, WM_CLOSE, 0, 0)
        except Exception:
            pass
    deadline = time.time() + 2.2
    while time.time() < deadline:
        time.sleep(0.15)
        if not process_exists(proc):
            res["method"] = "close"
            return res

    # 2) 还在就强制结束进程树
    try:
        subprocess.run(["taskkill", "/F", "/T", "/IM", proc],
                       capture_output=True, timeout=15)
    except Exception:
        pass
    # taskkill 返回后进程还可能残留一两秒才完全退出，轮询等一下再判定
    deadline = time.time() + 3.0
    while time.time() < deadline:
        time.sleep(0.2)
        if not process_exists(proc):
            res["method"] = "kill"
            return res
    res["method"] = "failed"
    return res


def main():
    procs = json.loads(sys.argv[1]) if len(sys.argv) > 1 else []
    out = []
    for p in procs:
        if not p:
            continue
        out.append(close_one(p))
    print(json.dumps({"ok": True, "results": out}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(json.dumps({"ok": False, "error": repr(e)}, ensure_ascii=False))
