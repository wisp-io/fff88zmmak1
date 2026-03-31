import express from "express";
import fetch from "node-fetch";

const app = express();
const PORT = process.env.PORT || 8080;

// Basic auth middleware — shared secret between Worker and this proxy
const AUTH_SECRET = process.env.PROXY_SECRET;

app.use((req, res, next) => {
  if (!AUTH_SECRET) return next(); // skip auth if no secret set (dev only)
  const token = req.headers["x-proxy-secret"];
  if (token !== AUTH_SECRET) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
});

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Proxy endpoint
app.get("/:fileId", async (req, res) => {
  const { fileId } = req.params;

  // Validate file ID
  if (!/^[a-zA-Z0-9_-]{6,12}$/.test(fileId)) {
    return res.status(400).json({ error: "Invalid file ID" });
  }

  const pdUrl = `https://pixeldrain.com/api/file/${fileId}?download`;

  let pdRes;
  try {
    pdRes = await fetch(pdUrl, {
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Referer": "https://pixeldrain.com/",
        "Origin": "https://pixeldrain.com",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "DNT": "1",
      },
    });
  } catch (err) {
    return res.status(502).json({ error: `Fetch failed: ${err.message}` });
  }

  if (!pdRes.ok) {
    return res.status(pdRes.status).json({ error: `PixelDrain error: ${pdRes.status}` });
  }

  // Forward relevant headers
  const forward = ["content-type", "content-length", "content-disposition", "last-modified"];
  forward.forEach(h => {
    const val = pdRes.headers.get(h);
    if (val) res.setHeader(h, val);
  });

  res.setHeader("Access-Control-Allow-Origin", "*");
  res.status(200);

  // Stream the file
  pdRes.body.pipe(res);
});

app.listen(PORT, () => {
  console.log(`Proxy server running on port ${PORT}`);
});
