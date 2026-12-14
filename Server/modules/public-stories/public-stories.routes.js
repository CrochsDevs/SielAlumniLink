import express from "express";
import { client } from "../../config/db.js";

const router = express.Router();
const stories = client.db("SielAlumni").collection("publicAlumniStories");

router.get("/", async (_req, res) => {
  try {
    const data = await stories.find({ published: true }, {
      projection: { name: 1, program: 1, year: 1, quote: 1, summary: 1, photo: 1, sourceUrl: 1 },
    }).sort({ publishedAt: -1, _id: 1 }).limit(6).toArray();
    res.json({ data });
  } catch {
    res.status(503).json({ message: "Alumni stories are temporarily unavailable." });
  }
});

export default router;
