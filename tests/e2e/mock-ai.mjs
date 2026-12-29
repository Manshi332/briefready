// Stand-in for the AI provider, so browser tests are free and repeatable. It is not used by the app itself.
import { createServer } from "node:http";
createServer((req, res) => {
  if (req.method !== "POST") return res.end("ok");
  let body = "";
  req.on("data", (d) => (body += d)).on("end", () => {
    const user = JSON.parse(body).messages[1].content;
    if (user.includes("FAIL")) { res.statusCode = 500; return res.end("{}"); }
    const points = [
      ["project_type", "Website", "modern website"], ["deliverable", "Menu page", "a menu page"], ["feature", "Contact form", "a contact form"],
      ["image_owner", "Client sends photos by 10 January", "We'll send the photos by 10 January"], ["style", "Modern", "modern"],
      ["launch_date", "ASAP", "ASAP"], ["budget", "₹25,000", "around 25k"],
      ["feature", "Online ordering", "with online ordering"], // invented on purpose
    ].map(([field, value, quote]) => ({ field, value, quote }));
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ points, vague_terms: [] }) } }] }));
  });
}).listen(3101);
