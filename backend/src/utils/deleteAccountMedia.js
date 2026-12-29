const fs = require("fs").promises;
const path = require("path");
const { pool } = require("../config/db");
const { assertNoSymlinkPath, getActiveUploadDir } = require("../config/mediaStorage");

async function getAccountMediaUrls(godId) {
  const result = await pool.query(
    `SELECT avatar_url AS value FROM god_profile WHERE god_id = $1
     UNION ALL SELECT cover_url FROM god_profile WHERE god_id = $1
     UNION ALL SELECT avatar_url FROM avatar WHERE god_id = $1
     UNION ALL SELECT media_url FROM heavenly_post WHERE author_god_id = $1
     UNION ALL SELECT carousel_urls::text FROM heavenly_post WHERE author_god_id = $1
     UNION ALL SELECT media_url FROM god_story WHERE god_id = $1
     UNION ALL SELECT file_url FROM media WHERE uploader_god_id = $1
     UNION ALL SELECT media_url FROM convo_message WHERE sender_god_id = $1
     UNION ALL SELECT attachment_url FROM private_message WHERE sender_god_id = $1 OR recipient_god_id = $1
     UNION ALL SELECT thumbnail_url FROM live_stream WHERE host_god_id = $1
     UNION ALL SELECT thumbnail_url FROM paas_game WHERE creator_god_id = $1
     UNION ALL SELECT manifest::text FROM paas_game WHERE creator_god_id = $1
     UNION ALL SELECT tc.content
       FROM tale_chapter tc
       JOIN tale t ON t.tale_id = tc.tale_id
       WHERE t.author_god_id = $1`,
    [godId]
  );
  const urls = new Set();
  const localUploadPattern = /\/api\/(?:uploads|whispers\/attachments)\/[A-Za-z0-9._-]+/g;
  for (const row of result.rows) {
    const text = String(row.value || "");
    for (const match of text.matchAll(localUploadPattern)) urls.add(match[0]);
  }
  return Array.from(urls);
}

async function isUploadStillReferenced(url) {
  const result = await pool.query(
    `SELECT EXISTS (
       SELECT 1 FROM god_profile WHERE avatar_url = $1 OR cover_url = $1
       UNION ALL SELECT 1 FROM avatar WHERE avatar_url = $1
       UNION ALL SELECT 1 FROM heavenly_post WHERE media_url = $1 OR carousel_urls::text LIKE '%' || $1 || '%'
       UNION ALL SELECT 1 FROM god_story WHERE media_url = $1
       UNION ALL SELECT 1 FROM media WHERE file_url = $1
       UNION ALL SELECT 1 FROM convo_message WHERE media_url = $1
       UNION ALL SELECT 1 FROM private_message WHERE attachment_url = $1
       UNION ALL SELECT 1 FROM live_stream WHERE thumbnail_url = $1
       UNION ALL SELECT 1 FROM paas_game WHERE thumbnail_url = $1 OR manifest::text LIKE '%' || $1 || '%'
       UNION ALL SELECT 1 FROM tale_chapter WHERE content LIKE '%' || $1 || '%'
     ) AS referenced`,
    [url]
  );
  return result.rows[0].referenced === true;
}

async function removeAccountMediaFiles(urls) {
  const activeDir = await getActiveUploadDir();
  const failures = [];
  for (const url of urls) {
    if (await isUploadStillReferenced(url)) continue;
    const parsed = new URL(url, "http://localhost");
    const isWhisper = parsed.pathname.startsWith("/api/whispers/attachments/");
    const prefix = isWhisper ? "/api/whispers/attachments/" : "/api/uploads/";
    const filename = path.basename(parsed.pathname.slice(prefix.length));
    if (!filename || filename === "." || filename === "..") continue;
    const filePath = path.join(activeDir, isWhisper ? "whispers" : "", filename);
    assertNoSymlinkPath(filePath);
    try {
      await fs.unlink(filePath);
    } catch (error) {
      if (error.code !== "ENOENT") failures.push(error);
    }
  }
  return failures;
}

module.exports = { getAccountMediaUrls, removeAccountMediaFiles };
