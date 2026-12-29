"""The news-bulletin reel template: headline strap, figures, source page, narration,
music and an illustrated presenter. Used for both news and repo-series reels.

build_bulletin() takes the same slide dicts as reel_maker / webreel.
"""
import base64
import datetime
import io
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from imageio_ffmpeg import get_ffmpeg_exe

import reel_maker as rm
import webreel

HERE = Path(__file__).parent
NEWS_ACCENT, REPO_ACCENT = "#F2CF1D", "#35D9B8"
MIN_SECS = {"hook": 2.8, "content": 3.8, "cta": 3.6}


def _page_html():
    faces = "".join(
        "@font-face{font-family:'%s';font-weight:%d;src:url(data:font/woff2;base64,%s) format('woff2')}"
        % (fam, weight, base64.b64encode((HERE / "fonts" / name).read_bytes()).decode())
        for fam, weight, name in (("Barlow", 800, "barlow800.woff2"), ("Barlow", 600, "barlow600.woff2"),
                                  ("Plex", 500, "plex500.woff2")))
    return (f"<!doctype html><meta charset='utf-8'><style>{faces}body{{margin:0}}</style>"
            f"<canvas id='out' width='{rm.W}' height='{rm.H}'></canvas>"
            f"<script>{(HERE / 'template.js').read_text(encoding='utf-8')}</script>")


def _capture(browser, url):
    """Top of the source page, laid out at phone width, as a tall JPEG data URL."""
    page = browser.new_page(viewport={"width": 440, "height": 1500}, device_scale_factor=2.4)   # phone width: big text
    try:
        resp = page.goto(url, wait_until="domcontentloaded", timeout=60000)
        try:
            page.wait_for_load_state("networkidle", timeout=12000)
        except Exception:
            pass
        title = (page.title() or "").lower()
        if resp is None or resp.status >= 400 or any(
                bad in title for bad in ("page not found", "rate limit", "too many requests",
                                         "access denied", "just a moment")):
            raise RuntimeError(f"web capture failed for {url}")
        page.wait_for_timeout(1200)
        webreel.clear_banners(page)
        top = page.evaluate("(()=>{const r=document.querySelector('article.markdown-body');"
                            "return r ? r.getBoundingClientRect().top + window.scrollY : 0})()")
        height = page.evaluate("document.documentElement.scrollHeight")
        y = max(0, min(int(top) - 20, height - 1500))
        page.evaluate(f"window.scrollTo(0,{y})")
        webreel.clear_banners(page, once=True)
        shot = page.screenshot(type="jpeg", quality=88)
        return "data:image/jpeg;base64," + base64.b64encode(shot).decode()
    finally:
        page.close()


def _envelope(voice, dur):
    """Narration loudness per video frame, 0..1, for the presenter's mouth."""
    rate = 24000
    per = rate // rm.FPS
    track = np.zeros(int(dur * rate) + rate)
    for clip, start in voice:
        raw = subprocess.run([get_ffmpeg_exe(), "-i", str(clip), "-f", "s16le", "-ac", "1",
                              "-ar", str(rate), "-"], capture_output=True, check=True).stdout
        a = np.frombuffer(raw, np.int16) / 32768
        o = int(start * rate)
        track[o:o + len(a)] += a[:max(0, len(track) - o)]
    rms = np.array([np.sqrt(np.mean(track[i * per:(i + 1) * per] ** 2)) for i in range(int(dur * rm.FPS))])
    loud = rms[rms > .01]
    ref = np.percentile(loud, 90) if len(loud) else 1.0
    return [round(float(x), 2) for x in np.clip(rms / ref, 0, 1)]


def _silence(path, secs=0.1):
    subprocess.run([get_ffmpeg_exe(), "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono",
                    "-t", str(secs), str(path)], capture_output=True, check=True)
    return path


def build_bulletin(specs, url, out="reel.mp4", topic="", series=False, workdir=None, labels=None):
    """A slide with its own "url" shows that page; labels overrides the on-screen wording."""
    from playwright.sync_api import sync_playwright
    tmp = Path(workdir) if workdir else Path(tempfile.mkdtemp(prefix="bulletin"))
    tmp.mkdir(parents=True, exist_ok=True)
    try:
        clips = rm._narrate(specs, tmp)        # raises: no silent reels
        scenes, voice, t = [], [], 0.0
        for i, (spec, (clip, secs)) in enumerate(zip(specs, clips)):
            start = t + 0.12
            length = max(MIN_SECS[spec["kind"]], secs + 0.35 + (0.8 if spec["kind"] == "cta" else 0))
            frames = int(round(length * rm.FPS))
            scenes.append({"kind": spec["kind"], "headline": spec.get("headline", ""),
                           "body": spec.get("body", ""), "a": t, "b": t + frames / rm.FPS})
            voice.append((clip, start))
            t += frames / rm.FPS
        dur = t
        total = int(round(dur * rm.FPS))

        domain = url.split("/")[2].removeprefix("www.") if (url or "").startswith("http") else ""
        today = datetime.date.today().strftime("%d %b %Y").upper()
        repo_label = specs[0].get("kicker", "").upper() if series else ""
        data = {
            "scenes": scenes, "fps": rm.FPS, "env": _envelope(voice, dur), "domain": domain,
            "accent": REPO_ACCENT if series else NEWS_ACCENT,
            "title": topic or specs[0].get("headline", ""),
            "bug": "AI REPOS" if series else "AI NEWS",
            "tab": repo_label if series else "AI NEWS",
            "stamp": repo_label if series else "AI NEWS",
            "eyebrow": f"{'100 AI REPOS' if series else 'AI NEWS'} · {today}",
            "source": f"SOURCE: {domain.upper()}" if domain else "",
        }
        data.update(labels or {})
        with sync_playwright() as p:
            browser = webreel._launch(p)
            data["shot"] = None
            if url:
                try:
                    data["shot"] = _capture(browser, url)
                except Exception as e:
                    print(f"  [bulletin] no source-page panel ({e!r:.120})")
            for spec, sc in zip(specs, scenes):
                if spec.get("url"):
                    try:
                        sc["shot"] = _capture(browser, spec["url"])
                        sc["label"] = spec["url"].split("//", 1)[1]
                    except Exception as e:
                        print(f"  [bulletin] no page panel for {spec['url']} ({e!r:.120})")
            page = browser.new_page(viewport={"width": rm.W, "height": rm.H})
            page.set_content(_page_html())
            page.evaluate("d => window.setup(d)", data)
            for f in range(total):
                jpg = page.evaluate("t => window.render(t)", f / rm.FPS)
                (tmp / f"f{f + 1:05d}.jpg").write_bytes(base64.b64decode(jpg.split(",", 1)[1]))
            browser.close()
        # a short silent clip at the very end keeps the mix as long as the picture
        voice.append((_silence(tmp / "tail.wav"), dur - 0.1))
        rm._encode(tmp, total, out, "0x121417", voice, pattern="f%05d.jpg")
        print(f"  [bulletin] {total} frames ({dur:.1f}s)")
        print(f"built {out}")
        return out
    finally:
        if workdir is None:
            shutil.rmtree(tmp, ignore_errors=True)
