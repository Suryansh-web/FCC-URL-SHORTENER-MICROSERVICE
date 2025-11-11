require("dotenv").config();
const express = require("express");
const cors = require("cors");
const dns = require("dns");
const urlparser = require("url");
const { MongoClient } = require("mongodb");

const app = express();

// === BASIC CONFIGURATION ===
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.urlencoded({ extended: true }));
app.use("/public", express.static(`${process.cwd()}/public`));

app.get("/", function (req, res) {
  res.sendFile(process.cwd() + "/views/index.html");
});

// === DATABASE CONNECTION ===
const client = new MongoClient(process.env.DB_URL, {
  serverSelectionTimeoutMS: 15000,
});

async function startServer() {
  try {
    await client.connect();
    console.log("✅ Connected to MongoDB");

    const db = client.db("urlshortener");
    const urls = db.collection("urls");

    // === API ENDPOINT ===
    app.post("/api/shorturl", async (req, res) => {
      const inputUrl = req.body.url;
      console.log("Received URL:", inputUrl);

      // ✅ STEP 1: Check if it starts with http:// or https://
      if (!/^https?:\/\/.+/i.test(inputUrl)) {
        return res.json({ error: "invalid url" });
      }

      // ✅ STEP 2: Validate domain with DNS lookup
      const hostname = urlparser.parse(inputUrl).hostname;
      dns.lookup(hostname, async (err, address) => {
        if (err || !address) {
          return res.json({ error: "invalid url" });
        }

        // ✅ STEP 3: Avoid duplicates
        const existing = await urls.findOne({ original_url: inputUrl });
        if (existing) {
          return res.json({
            original_url: existing.original_url,
            short_url: existing.short_url,
          });
        }

        // ✅ STEP 4: Insert new URL
        const urlCount = await urls.countDocuments();
        const urlDoc = {
          original_url: inputUrl,
          short_url: urlCount + 1,
        };

        await urls.insertOne(urlDoc);
        console.log("Inserted:", urlDoc);
        res.json(urlDoc);
      });
    });

    // === REDIRECT ENDPOINT ===
    app.get("/api/shorturl/:short_url", async (req, res) => {
      const shortUrl = parseInt(req.params.short_url);
      const urlDoc = await urls.findOne({ short_url: shortUrl });

      if (!urlDoc) {
        return res.json({ error: "invalid url" });
      }

      res.redirect(urlDoc.original_url);
    });

    // === START SERVER ===
    app.listen(port, () => {
      console.log(`🚀 Listening on port ${port}`);
    });
  } catch (err) {
    console.error("❌ Error starting server:", err);
  }
}

startServer();
