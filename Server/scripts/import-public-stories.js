import { client } from "../config/db.js";

const articleBase = "https://clsu.edu.ph/news-and-updates/article/";
const stories = [
  {
    _id: "lourdes-cruz-2024",
    name: "Lourdes G. Cruz",
    program: "Secondary Education",
    year: 2024,
    quote: "Maniwala at magtiwala ka lang dahil habang may pangarap tayo, may pag-asa.",
    summary: "After helping her son through college, Lourdes earned her own degree at 50. Her father was there to see it.",
    photo: "/clsu-lourdes-cruz.jpg",
    sourceUrl: articleBase + "achievement-unlocked-the-story-of-a-golden-graduate",
    publishedAt: new Date("2024-02-21"),
  },
  {
    _id: "john-henry-tenorio-2023",
    name: "John Henry L. Tenorio",
    program: "Agricultural and Biosystems Engineering",
    year: 2022,
    quote: "Lahat ng ito ay para sa kanila, lalo na kay Mama",
    summary: "John Henry placed fourth in the September 2023 licensure exam. He dedicated the achievement to his family.",
    photo: "/clsu-john-henry-tenorio.jpg",
    sourceUrl: articleBase + "clsu-alumnus-tops-abe-licensure-exam-cen-produces-88-new-licensed-agricultural-and-biosystems-engineers",
    publishedAt: new Date("2023-09-20"),
  },
  {
    _id: "jerwin-de-leon-2022",
    name: "Jerwin De Leon",
    program: "Mathematics",
    year: 2022,
    quote: "My success is not for me, it is for my family",
    summary: "Mathematics once made Jerwin cry. At CLSU he went on to lead the Math and Physics Circle and tutor fellow students.",
    photo: "/clsu-jerwin-de-leon.jpg",
    sourceUrl: articleBase + "success-in-the-eyes-of-a-summa-cum-laude",
    publishedAt: new Date("2022-07-14"),
  },
];

try {
  const collection = client.db("SielAlumni").collection("publicAlumniStories");
  const result = await collection.bulkWrite(stories.map(({ _id, ...fields }) => ({
    updateOne: { filter: { _id }, update: { $setOnInsert: { ...fields, published: true } }, upsert: true },
  })));
  console.log(`Imported ${result.upsertedCount} stories. Already present: ${result.matchedCount}.`);
} catch (error) {
  console.error("Story import failed", error.code || error.name);
  process.exitCode = 1;
} finally {
  await client.close();
}
