# -*- coding: utf-8 -*-
"""
deliver.py — 把一个已写入剪贴板的文本投递给本机 AI 客户端：
  必要时先切换到指定对话（深链 / CDP 点击 / 快捷键搜索）→ 激活窗口 → 点击输入框 → Ctrl+V → 回车
用法: python deliver.py <任务.json>
任务.json: {"proc":"Doubao.exe","launch":"D:\\...\\Doubao.exe",
            "click":{"rx":0.5,"ry":0.92},"send_key":"ENTER"}
可选字段:
  open_url    深链（WorkBuddy: workbuddy://chat/<sessionId>）
  switch_cdp  {"port":9334,"type":"dsh","session":"session-xxx","timeout":20000}
  switch_keys {"query":"对话标题关键词"}
  launch_args 启动客户端时附带的参数（DeepSeek: --remote-debugging-port=9334）
  text        要发送的文本（用快捷键切换对话时会临时借剪贴板粘贴搜索词，之后再恢复）
输出: 一行 JSON 结果
"""
import sys, os, json, time, subprocess, shutil, urllib.request
import ctypes
import ctypes.wintypes as wt

# 不能把 ELECTRON_RUN_AS_NODE 传给随后拉起的 Electron 系客户端（否则会被当 node 脚本直接退出）
os.environ.pop("ELECTRON_RUN_AS_NODE", None)

u = ctypes.windll.user32
k = ctypes.windll.kernel32

try:
    u.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))  # PER_MONITOR_AWARE_V2
except Exception:
    try:
        u.SetProcessDPIAware()
    except Exception:
        pass

u.GetWindow.restype = wt.HWND
u.GetWindow.argtypes = [wt.HWND, wt.UINT]
u.GetForegroundWindow.restype = wt.HWND
u.SetForegroundWindow.argtypes = [wt.HWND]
u.ShowWindow.argtypes = [wt.HWND, ctypes.c_int]
u.IsWindowVisible.argtypes = [wt.HWND]
u.IsIconic.argtypes = [wt.HWND]
u.GetWindowTextLengthW.argtypes = [wt.HWND]
u.GetWindowPlacement.argtypes = [wt.HWND, ctypes.c_void_p]
u.GetWindowRect.argtypes = [wt.HWND, ctypes.c_void_p]

VK_MENU, VK_CONTROL, VK_RETURN, VK_V, VK_A, VK_K, VK_DELETE = 0x12, 0x11, 0x0D, 0x56, 0x41, 0x4B, 0x2E
SW_RESTORE, SW_SHOW = 9, 5
MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP = 0x0002, 0x0004


class RECT(ctypes.Structure):
    _fields_ = [("left", ctypes.c_long), ("top", ctypes.c_long),
                ("right", ctypes.c_long), ("bottom", ctypes.c_long)]


def exe_path(pid):
    h = k.OpenProcess(0x1000, False, pid)
    if not h:
        return ""
    buf = ctypes.create_unicode_buffer(520)
    size = wt.DWORD(520)
    ok = k.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(size))
    k.CloseHandle(h)
    return buf.value if ok else ""


def vis_rect(h):
    r = RECT()
    try:
        hr = ctypes.windll.dwmapi.DwmGetWindowAttribute(
            wt.HWND(h), ctypes.c_uint(9), ctypes.byref(r), ctypes.sizeof(r))
        if hr == 0 and r.right > r.left and r.bottom > r.top:
            return r
    except Exception:
        pass
    u.GetWindowRect(h, ctypes.byref(r))
    return r


class WINDOWPLACEMENT(ctypes.Structure):
    _fields_ = [("length", wt.UINT), ("flags", wt.UINT), ("showCmd", wt.UINT),
                ("ptMin", wt.POINT), ("ptMax", wt.POINT), ("rcNormal", RECT)]


def normal_rect(h):
    """最小化窗口用 GetWindowPlacement 的还原位置；正常窗口取可见边框。"""
    if u.IsIconic(h):
        wp = WINDOWPLACEMENT()
        wp.length = ctypes.sizeof(wp)
        if u.GetWindowPlacement(h, ctypes.byref(wp)):
            rs = wp.rcNormal
            return RECT(rs.left, rs.top, rs.right, rs.bottom)
    return vis_rect(h)


def find_windows(proc):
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
        if u.GetWindow(h, 4):  # GW_OWNER：跳过附属/工具窗口
            return True
        if u.GetWindowTextLengthW(h) <= 0:
            return True
        r = normal_rect(h)
        if (r.right - r.left) < 200 or (r.bottom - r.top) < 200:
            return True
        res.append(h)
        return True

    u.EnumWindows(EnumProc(cb), 0)
    return res


def pick_main(hs):
    best, best_area = None, 0
    for h in hs:
        r = normal_rect(h)
        a = (r.right - r.left) * (r.bottom - r.top)
        if a > best_area:
            best, best_area = h, a
    return best


def clean_env():
    """子进程不要继承 ELECTRON_RUN_AS_NODE，否则 Electron 客户端会被当成 node 脚本直接退出。"""
    return {k2: v for k2, v in os.environ.items() if k2.upper() != "ELECTRON_RUN_AS_NODE"}


def launch(path, args=None):
    try:
        d = os.path.dirname(path)
        subprocess.Popen([path] + list(args or []), cwd=d if os.path.isdir(d) else None, env=clean_env(),
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         close_fds=True)
        return True
    except Exception:
        return False


def launch_cmd(path):
    """按用户习惯走桌面 .cmd 启动（例如带代理参数打开客户端）。"""
    try:
        d = os.path.dirname(path)
        subprocess.Popen(["cmd.exe", "/c", path], cwd=d if os.path.isdir(d) else None,
                         env=clean_env(), creationflags=0x08000000,
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return True
    except Exception:
        return False


def wait_windows(proc, seconds):
    end = time.time() + seconds
    while time.time() < end:
        hs = find_windows(proc)
        if hs:
            return hs
        time.sleep(0.25)
    return []


def shell_open_url(url):
    """用系统壳打开自定义协议深链（例如 workbuddy://chat/<sessionId> 切换对话）。"""
    try:
        fn = ctypes.windll.shell32.ShellExecuteW
        fn.argtypes = [wt.HWND, wt.LPCWSTR, wt.LPCWSTR, wt.LPCWSTR, wt.LPCWSTR, ctypes.c_int]
        fn.restype = ctypes.c_void_p
        r = fn(None, "open", url, None, None, 1)
        if r is None:
            return False
        return int(r) > 32
    except Exception:
        return False


class PROCESSENTRY32W(ctypes.Structure):
    _fields_ = [("dwSize", wt.DWORD), ("cntUsage", wt.DWORD), ("th32ProcessID", wt.DWORD),
                ("th32DefaultHeapID", ctypes.c_void_p), ("th32ModuleID", wt.DWORD),
                ("cntThreads", wt.DWORD), ("th32ParentProcessID", wt.DWORD),
                ("pcPriClassBase", ctypes.c_long), ("dwFlags", wt.DWORD),
                ("szExeFile", wt.WCHAR * 260)]


def process_exists(proc):
    """后台是否已经有这个进程在跑（哪怕窗口还没出现/在托盘）。"""
    target = os.path.basename(proc).lower()
    k.CreateToolhelp32Snapshot.restype = ctypes.c_void_p
    k.CreateToolhelp32Snapshot.argtypes = [wt.DWORD, wt.DWORD]
    k.CloseHandle.argtypes = [ctypes.c_void_p]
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


# ---------- 剪贴板 / 键盘 / 鼠标 ----------
_clip_ready = False


def set_clipboard(text):
    """把文本写入系统剪贴板（CF_UNICODETEXT）。"""
    global _clip_ready
    if not _clip_ready:
        k.GlobalAlloc.restype = ctypes.c_void_p
        k.GlobalAlloc.argtypes = [wt.UINT, ctypes.c_size_t]
        k.GlobalLock.restype = ctypes.c_void_p
        k.GlobalLock.argtypes = [ctypes.c_void_p]
        k.GlobalUnlock.argtypes = [ctypes.c_void_p]
        k.GlobalFree.restype = ctypes.c_void_p
        k.GlobalFree.argtypes = [ctypes.c_void_p]
        u.OpenClipboard.argtypes = [wt.HWND]
        u.OpenClipboard.restype = wt.BOOL
        u.EmptyClipboard.argtypes = []
        u.SetClipboardData.argtypes = [wt.UINT, ctypes.c_void_p]
        u.SetClipboardData.restype = ctypes.c_void_p
        u.CloseClipboard.argtypes = []
        _clip_ready = True
    data = (str(text) + "\0").encode("utf-16-le")
    for _ in range(40):
        if u.OpenClipboard(None):
            break
        time.sleep(0.03)
    else:
        return False
    try:
        u.EmptyClipboard()
        h = k.GlobalAlloc(0x0002, len(data))
        if not h:
            return False
        p = k.GlobalLock(h)
        ctypes.memmove(p, data, len(data))
        k.GlobalUnlock(h)
        if not u.SetClipboardData(13, h):
            k.GlobalFree(h)
            return False
        return True
    finally:
        u.CloseClipboard()


def press(vk):
    u.keybd_event(vk, 0, 0, 0)
    time.sleep(0.02)
    u.keybd_event(vk, 0, 2, 0)
    time.sleep(0.04)


def chord(mod, vk):
    u.keybd_event(mod, 0, 0, 0)
    time.sleep(0.03)
    press(vk)
    u.keybd_event(mod, 0, 2, 0)
    time.sleep(0.06)


def click_xy(x, y, after=0.15):
    u.SetCursorPos(int(x), int(y))
    time.sleep(0.08)
    u.mouse_event(MOUSEEVENTF_LEFTDOWN, 0, 0, 0, 0)
    time.sleep(0.03)
    u.mouse_event(MOUSEEVENTF_LEFTUP, 0, 0, 0, 0)
    time.sleep(after)


def bring_front(h):
    """置前窗口；若它不是置顶窗口，临时提为置顶以盖过其它悬浮窗，返回 (是否成功, 是否临时置顶)。"""
    u.GetWindowLongW.restype = ctypes.c_long
    ex = u.GetWindowLongW(h, -20)  # GWL_EXSTYLE
    was_top = bool(ex & 0x8)       # WS_EX_TOPMOST
    if u.IsIconic(h):
        u.ShowWindow(h, SW_RESTORE)
    else:
        u.ShowWindow(h, SW_SHOW)
    if not was_top:
        u.SetWindowPos(h, ctypes.c_void_p(-1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010)  # HWND_TOPMOST
    # 解锁前台限制的经典技巧：先按一下 Alt
    u.keybd_event(VK_MENU, 0, 0, 0)
    u.keybd_event(VK_MENU, 0, 2, 0)
    u.SetForegroundWindow(h)
    time.sleep(0.25)
    if u.GetForegroundWindow() != h:
        try:
            u.SwitchToThisWindow(h, True)
        except Exception:
            pass
        time.sleep(0.2)
    return u.GetForegroundWindow() == h, (not was_top)


def restore_z_order(h, temp_top):
    if temp_top:
        time.sleep(0.15)
        try:
            u.SetWindowPos(h, ctypes.c_void_p(-2), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010)  # 还原成非置顶
        except Exception:
            pass


def paste_and_send(send_key):
    chord(VK_CONTROL, VK_V)
    time.sleep(0.28)
    sk = (send_key or "ENTER").upper()
    if sk in ("CTRL+ENTER", "CTRL_ENTER"):
        u.keybd_event(VK_CONTROL, 0, 0, 0)
        time.sleep(0.03)
        press(VK_RETURN)
        u.keybd_event(VK_CONTROL, 0, 2, 0)
    elif sk in ("NONE", ""):
        pass
    else:
        press(VK_RETURN)


# ---------- 对话切换 ----------
def cdp_alive(port, timeout=0.6):
    try:
        with urllib.request.urlopen("http://127.0.0.1:%d/json/version" % int(port), timeout=timeout) as r:
            return 200 <= r.status < 300
    except Exception:
        return False


def cdp_switch(job, out):
    """通过 cdp_switch.js 在客户端页面里点侧栏会话行（DeepSeek）。"""
    sw = job.get("switch_cdp") or {}
    port = int(sw.get("port") or 9334)
    node = job.get("node") or shutil.which("node") or "node"
    script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cdp_switch.js")
    cmd = [node, script, "--port", str(port), "--type", str(sw.get("type") or "dsh"),
           "--session", str(sw.get("session") or ""),
           "--timeout", str(int(sw.get("timeout") or 20000))]
    if sw.get("title"):
        cmd += ["--title", str(sw["title"])]
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                           timeout=45, creationflags=0x08000000)
    except Exception as e:
        d = {"ok": False, "error": repr(e)}
    else:
        lines = [l for l in (p.stdout or "").strip().splitlines() if l.strip()]
        try:
            d = json.loads(lines[-1]) if lines else {"ok": False, "error": "cdp_no_output"}
        except Exception:
            d = {"ok": False, "error": "cdp_bad_output", "raw": (p.stdout or "")[:200]}
    out["switch"] = d
    return bool(d.get("ok"))


def main():
    job = json.load(open(sys.argv[1], encoding="utf-8"))
    proc = job.get("proc", "")
    out = {"ok": False, "proc": proc}
    switch_cdp = job.get("switch_cdp") or None
    switch_keys = job.get("switch_keys") or None
    launch_path = job.get("launch") or ""
    launch_args = job.get("launch_args") or []
    cmd_path = job.get("launch_cmd") or ""

    hs = find_windows(proc)

    # ---- 需要 CDP 的客户端（DeepSeek）：确保实例带调试端口在跑 ----
    if switch_cdp:
        port = int(switch_cdp.get("port") or 9334)
        if not cdp_alive(port):
            if process_exists(proc):
                # 手动启动的实例没带调试端口：正常关闭后带参数重开一次
                try:
                    import close_apps
                    out["relaunch"] = close_apps.close_one(proc).get("method")
                except Exception as e:
                    out["relaunch_error"] = repr(e)
                time.sleep(0.6)
                hs = find_windows(proc)
            if not hs:
                if launch_path and os.path.isfile(launch_path):
                    out["launched"] = launch(launch_path, launch_args)
                    if out["launched"]:
                        hs = wait_windows(proc, 70)
                        settle = job.get("settle_ms")
                        time.sleep((3000 if settle is None else float(settle)) / 1000.0)
                if not hs:
                    out["error"] = "window_not_found"
                    print(json.dumps(out, ensure_ascii=False))
                    return
            deadline = time.time() + 20
            while time.time() < deadline and not cdp_alive(port):
                time.sleep(0.3)
            if not cdp_alive(port):
                out["error"] = "cdp_unavailable"
                print(json.dumps(out, ensure_ascii=False))
                return

    # 可选：先通过深链（open_url）切到指定对话（WorkBuddy）
    open_url = job.get("open_url") or ""
    if open_url:
        opened = shell_open_url(open_url)
        out["opened_url"] = opened
        if opened:
            if hs:
                # 客户端已在运行：等它完成对话切换再点输入框
                nav = job.get("nav_wait_ms")
                time.sleep((1800 if nav is None else float(nav)) / 1000.0)
            else:
                # 客户端没开：深链会顺带拉起客户端，等窗口出现再等加载
                hs = wait_windows(proc, 70)
                if hs:
                    settle = job.get("settle_ms")
                    time.sleep((5000 if settle is None else float(settle)) / 1000.0)
            hs = find_windows(proc)

    if not hs:
        # 后台已有进程（可能刚启动或窗口还没建好）：先等一会，避免重复拉起
        if process_exists(proc):
            hs = wait_windows(proc, 4)
        if not hs:
            # 后台没有：优先按用户指定的 .cmd 启动（可带代理等参数），没有再退回直接启动 exe
            launched = False
            if cmd_path and os.path.isfile(cmd_path):
                out["launched_cmd"] = launch_cmd(cmd_path)
                launched = out["launched_cmd"]
            if not launched and launch_path and os.path.isfile(launch_path):
                out["launched"] = launch(launch_path, launch_args)
                launched = out["launched"]
            if launched:
                hs = wait_windows(proc, 70)
        if not hs:
            out["error"] = "window_not_found"
            print(json.dumps(out, ensure_ascii=False))
            return
        # 新建的窗口往往先出现黑屏/加载页，内容就绪才能点输入框
        settle = job.get("settle_ms")
        if settle is None:
            settle = 3000 if out.get("launched_cmd") or out.get("launched") else 0
        if settle and settle > 0:
            time.sleep(settle / 1000.0)

    h = pick_main(hs)
    front_ok, temp_top = bring_front(h)
    out["front"] = front_ok
    time.sleep(0.35)

    r = vis_rect(h)
    # 若窗口大部分在屏幕外，先拉回可见区域再点，避免点到屏幕外
    sw, sh = u.GetSystemMetrics(0), u.GetSystemMetrics(1)
    if r.left < -20 or r.top < -20 or r.right > sw + 20 or r.bottom > sh + 20:
        w0, h0 = r.right - r.left, r.bottom - r.top
        nx = min(max(r.left, 0), max(0, sw - w0))
        ny = min(max(r.top, 0), max(0, sh - h0))
        u.SetWindowPos(h, 0, nx, ny, 0, 0, 0x0001 | 0x0004 | 0x0010)
        time.sleep(0.25)
        r = vis_rect(h)
    w, hh = r.right - r.left, r.bottom - r.top
    out["rect"] = [r.left, r.top, w, hh]

    # ---- CDP 点击侧栏会话行切换（DeepSeek）----
    if switch_cdp:
        if not cdp_switch(job, out):
            restore_z_order(h, temp_top)
            out["error"] = "switch_failed"
            print(json.dumps(out, ensure_ascii=False))
            return
        nav = job.get("nav_wait_ms")
        time.sleep((900 if nav is None else float(nav)) / 1000.0)

    # ---- 快捷键搜索切换（Antigravity: Ctrl+K → 粘贴关键词 → Enter）----
    if switch_keys:
        q = str(switch_keys.get("query") or "")
        if q:
            # 先点窗口上部空白处，让 webview 拿到键盘焦点
            click_xy(r.left + w * 0.5, r.top + hh * 0.15, after=0.35)
            chord(VK_CONTROL, VK_K)
            time.sleep(0.95)
            # 清掉上次可能残留的搜索词
            chord(VK_CONTROL, VK_A)
            time.sleep(0.08)
            press(VK_DELETE)
            time.sleep(0.12)
            set_clipboard(q)
            time.sleep(0.08)
            chord(VK_CONTROL, VK_V)
            time.sleep(0.75)
            press(VK_RETURN)
            k_wait = job.get("switch_wait_ms")
            time.sleep((2200 if k_wait is None else float(k_wait)) / 1000.0)
            # 剪贴板恢复为真正要发送的文本
            if job.get("text") is not None:
                set_clipboard(str(job["text"]))
                time.sleep(0.08)
            out["switched_keys"] = q

    click = job.get("click") or {}
    if click:
        rx = float(click.get("rx", 0.5))
        x = int(r.left + w * rx)
        if click.get("fromBottom") is not None:
            # 用“距窗口底边多少像素”定位（适合输入框贴底、窗口高度会变的客户端）
            y = int(r.bottom - float(click["fromBottom"]))
            out["click_mode"] = "fromBottom"
        else:
            ry = float(click.get("ry", 0.9))
            y = int(r.top + hh * ry)
            out["click_mode"] = "ratio"
        click_xy(x, y, after=0.22)
        out["clicked"] = [x, y]

    paste_and_send(job.get("send_key", "ENTER"))
    restore_z_order(h, temp_top)
    out["ok"] = True
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(json.dumps({"ok": False, "error": repr(e)}, ensure_ascii=False))
