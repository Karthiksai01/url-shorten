const express = require("express");
const { customAlphabet } = require("nanoid");
const prisma = require("./lib/prisma");
const path = require("path");

const nanoid = customAlphabet("0123456789abcdefghijklmnopqrstuvwxyz", 7);
const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));
// =============== Home Page ===============
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// =============== Create Short Link ===============
app.post("/shorten", async (req, res) => {
  const { url, title } = req.body;

  let normalized = url.trim();
  if (!/^https?:\/\//i.test(normalized)) normalized = "https://" + normalized;

  const slug = nanoid();

  const link = await prisma.link.create({
    data: {
      slug,
      url: normalized,
      title: title || null,
    },
  });

  res.json({
    success: true,
    shortUrl: `${process.env.BASE_URL}/${link.slug}`,
  });
});

// =============== Dashboard ===============
app.get("/dashboard", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "dashboard.html"));
});

app.get("/api/links", async (req, res) => {
  const links = await prisma.link.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      clickEvents: true,
    },
  });

  res.json(links);
});

// =============== Delete a Link ===============
app.delete("/api/links/:id", async (req, res) => {
  const id = Number(req.params.id);
  await prisma.clickEvent.deleteMany({ where: { linkId: id } });
  await prisma.link.delete({ where: { id } });
  res.json({ success: true });
});

// =============== Redirect Short URL ===============
app.get("/:slug", async (req, res) => {
  const slug = req.params.slug;

  const link = await prisma.link.findUnique({
    where: { slug },
  });

  if (!link) return res.status(404).send("URL not found");

  // Log click
  await prisma.clickEvent.create({
    data: {
      linkId: link.id,
      referrer: req.headers.referer || null,
      ua: req.headers["user-agent"] || null,
    },
  });

  await prisma.link.update({
    where: { id: link.id },
    data: { clicks: { increment: 1 } },
  });

  res.redirect(link.url);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Server running on " + PORT));
