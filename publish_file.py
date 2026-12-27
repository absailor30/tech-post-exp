"""Publish one already-rendered reel. Usage: python publish_file.py images/<dir>

The folder holds reel.mp4 and post.json {topic, caption, comment, story_url}.
It must already be pushed to main: Instagram fetches the video from the CDN.
"""
import json
import sys

from autonomous_run import (BASE, CDN_SHA_BASE, git_out, log, post_seed_comment,
                            publish_reel, verify_ig_token)


def main(folder):
    folder = folder.strip("/")
    post = json.loads((BASE / folder / "post.json").read_text(encoding="utf-8"))
    logf = BASE / "log.jsonl"
    if any(json.loads(l).get("video_path") == f"{folder}/reel.mp4"
           for l in logf.read_text(encoding="utf-8").splitlines()
           if '"video_path"' in l):
        print("this reel is already published — nothing to do")
        return
    verify_ig_token()
    url = f"{CDN_SHA_BASE}{git_out('rev-parse', 'HEAD')}/{folder}/reel.mp4"
    print(f"publishing {url}")
    result = publish_reel(url, post["caption"])
    log("autonomous_post", media_id=result["id"], topic=post["topic"], format="reel",
        caption=post["caption"], story_url=post.get("story_url", ""),
        video_path=f"{folder}/reel.mp4", repost=post.get("repost", False))
    print(f"published reel, media id {result['id']}")
    post_seed_comment(result["id"], post["topic"], post["caption"], fixed=post.get("comment"))


if __name__ == "__main__":
    main(sys.argv[1])
