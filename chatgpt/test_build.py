from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import json
import unittest

from build import build, ROOT, SKILL


class Packaging(unittest.TestCase):
    def test_offline_update(self):
        with TemporaryDirectory() as tmp:
            old, new = Path(tmp)/"old.zip", Path(tmp)/"new.zip"
            artwork = b"\x89PNG\r\n\x1a\n" + b"fixture"
            with ZipFile(old,"w") as z:
                z.writestr("plugin.json",json.dumps({"name":"rocketbids-earthwork","version":"1.0.0"}))
                z.write(ROOT/"mcp.json","mcp.json")
                z.writestr("assets/icon.png",artwork)
                z.writestr("assets/logo.png",artwork)
            url = "https://example.org/test-only.mp4"
            build(old,url,new)
            with ZipFile(new) as z:
                self.assertEqual(z.read("assets/icon.png"),artwork)
                self.assertEqual(z.read("assets/logo.png"),artwork)
                self.assertIn(b"excavation_volume",z.read(SKILL))
                info = json.loads(z.read("plugin.json"))["extensions"]["com.openai"]
                interface = info["interface"]
                self.assertLessEqual(len(interface["shortDescription"]),30)
                self.assertLessEqual(len(interface["longDescription"]),4000)
                self.assertLessEqual(len(interface["defaultPrompt"]),3)
                self.assertTrue(all(len(p)<=128 for p in interface["defaultPrompt"]))
                self.assertEqual(info["review"]["demo_recording_url"],url)
                self.assertEqual(len(info["review"]["test_cases"]["positive"]),5)
                self.assertEqual(len(info["review"]["test_cases"]["negative"]),3)
                self.assertEqual(info["publication"]["countries"],["US","CA"])
            with self.assertRaises(FileExistsError):
                build(old,url,new)


if __name__ == "__main__":
    unittest.main()
