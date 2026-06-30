import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // JSON body parser with increased limit for base64 images
  app.use(express.json({ limit: "50mb" }));

  // Helper for lazy Gemini SDK loading and mock fallback
  let aiInstance: GoogleGenAI | null = null;
  function getAI() {
    if (!aiInstance) {
      const apiKey = process.env.GEMINI_API_KEY;
      if (apiKey && apiKey !== "MY_GEMINI_API_KEY") {
        aiInstance = new GoogleGenAI({ apiKey });
      } else {
        console.warn("GEMINI_API_KEY is not configured or uses placeholder. Running in mock/fallback mode.");
      }
    }
    return aiInstance;
  }

  // API 1: AI-Powered Issue Reporting (Image/Text Analysis)
  app.post("/api/issues/analyze", async (req, res) => {
    try {
      const { imageBase64, description } = req.body;
      const ai = getAI();

      if (!ai) {
        // Mock fallback for analysis if Gemini is not configured
        console.log("Mocking issue analysis...");
        const categories = ["Pothole", "Water Leakage", "Damaged Streetlight", "Garbage Accumulation", "Road Infrastructure Damage", "Other Public Safety Issue"];
        const severities = ["Low", "Medium", "High"];
        const depts = ["Road Maintenance", "Water Department", "Traffic Controls", "Environmental Services", "Public Works", "Safety & Code Enforcement"];

        // Simple heuristic fallback based on words in description
        let category = categories[5];
        let dept = depts[4];
        let severity = "Medium";

        const descLower = (description || "").toLowerCase();
        if (descLower.includes("pothole") || descLower.includes("road") || descLower.includes("hole")) {
          category = "Pothole";
          dept = "Road Maintenance";
          severity = "High";
        } else if (descLower.includes("water") || descLower.includes("leak") || descLower.includes("pipe")) {
          category = "Water Leakage";
          dept = "Water Department";
          severity = "High";
        } else if (descLower.includes("light") || descLower.includes("dark") || descLower.includes("lamp")) {
          category = "Damaged Streetlight";
          dept = "Traffic Controls";
          severity = "Medium";
        } else if (descLower.includes("trash") || descLower.includes("garbage") || descLower.includes("waste")) {
          category = "Garbage Accumulation";
          dept = "Environmental Services";
          severity = "Low";
        }

        return res.json({
          category,
          severity,
          aiDescription: description || "Reported community issue awaiting detailed validation.",
          department: dept
        });
      }

      // If we have an image
      let contents: any[] = [];
      if (imageBase64) {
        contents.push({
          inlineData: {
            mimeType: "image/jpeg",
            data: imageBase64.split(",")[1] || imageBase64
          }
        });
      }

      contents.push(
        `Analyze this community issue report image. ${description ? "User Description: " + description : ""}. 
        Return a JSON object of this exact format:
        {
          "category": "Pothole" | "Water Leakage" | "Damaged Streetlight" | "Garbage Accumulation" | "Road Infrastructure Damage" | "Other Public Safety Issue",
          "severity": "Low" | "Medium" | "High",
          "aiDescription": "a high-quality summary describing the issue shown",
          "department": "responsible municipal department name (e.g., Road Maintenance, Water Department, Traffic Controls, Environmental Services, Public Works, Safety & Code Enforcement)"
        }
        Return ONLY valid JSON. Use strict JSON output format.`
      );

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents,
        config: {
          responseMimeType: "application/json"
        }
      });

      const text = response.text || "{}";
      const parsed = JSON.parse(text.trim());
      res.json(parsed);

    } catch (error) {
      console.error("Analysis Error:", error);
      res.status(500).json({ error: "Failed to analyze issue. Please try again or provide description." });
    }
  });

  // API 2: Duplicate Detection
  app.post("/api/issues/check-duplicate", async (req, res) => {
    try {
      const { description, category, location, existingIssues } = req.body;
      const ai = getAI();

      if (!ai || !existingIssues || existingIssues.length === 0) {
        return res.json({
          isDuplicate: false,
          duplicateIssueId: null,
          reason: "No duplicate detected."
        });
      }

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          `Compare this new community issue report with existing issues to detect if it's a duplicate.
          New Issue:
          Category: ${category}
          Description: ${description}
          Location: ${JSON.stringify(location)}

          Existing Issues database:
          ${JSON.stringify(existingIssues.slice(0, 10))} // Limit to 10 for tokens

          Return a JSON object:
          {
            "isDuplicate": true | false,
            "duplicateIssueId": "id of duplicate issue or null",
            "reason": "explanation of similarity"
          }
          Use strict JSON output format.`
        ],
        config: {
          responseMimeType: "application/json"
        }
      });

      const text = response.text || "{}";
      const parsed = JSON.parse(text.trim());
      res.json(parsed);

    } catch (error) {
      console.error("Duplicate Check Error:", error);
      res.json({ isDuplicate: false, duplicateIssueId: null, reason: "Bypassed duplicate detection due to service limit." });
    }
  });

  // API 3: Priority Scoring
  app.post("/api/issues/calculate-priority", async (req, res) => {
    try {
      const { severity, confirmationsCount, publicRisk, locationImportance } = req.body;
      const ai = getAI();

      if (!ai) {
        // Calculate basic score using formula if no AI
        let base = severity === "High" ? 60 : severity === "Medium" ? 40 : 20;
        base += Math.min(confirmationsCount * 5, 20);
        base += (publicRisk || 3) * 4;
        return res.json({
          score: Math.min(base, 100),
          reason: `Calculated priority index based on ${severity} severity and ${confirmationsCount} confirmation votes.`
        });
      }

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          `Analyze and assign a Priority Score between 1 and 100 for this municipal issue.
          Inputs:
          Severity Level: ${severity}
          Community Confirmation Votes: ${confirmationsCount}
          Public Safety/Environmental Risk Level (1 to 5): ${publicRisk}
          Area Importance (e.g. Near school, main highway, residential lane): ${locationImportance}

          Return a JSON object:
          {
            "score": number between 1 and 100,
            "reason": "one brief sentence explaining the priority logic"
          }
          Use strict JSON output format.`
        ],
        config: {
          responseMimeType: "application/json"
        }
      });

      const text = response.text || "{}";
      const parsed = JSON.parse(text.trim());
      res.json(parsed);

    } catch (error) {
      console.error("Priority Score Error:", error);
      res.json({ score: 50, reason: "Assigned neutral baseline priority score." });
    }
  });

  // API 4: AI Civic Chat Assistant
  app.post("/api/chat", async (req, res) => {
    try {
      const { message, chatHistory, issuesContext } = req.body;
      const ai = getAI();

      if (!ai) {
        return res.json({
          reply: `Hello! I am your AI Civic Assistant. It looks like the Gemini API is not fully configured yet, but I can help answer based on local logic. Currently, we have ${issuesContext?.length || 0} active reports listed. How can I help you today?`
        });
      }

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          `You are the Community Hero AI Civic Assistant, an elegant, empathetic, and professional chatbot for citizen-municipal communication.
          Your task is to answer user queries using the database of reported community issues.

          Here is the database of current community issues:
          ${JSON.stringify(issuesContext || [])}

          User Chat History:
          ${JSON.stringify(chatHistory || [])}

          Current User Message:
          "${message}"

          Provide a professional, extremely helpful, structured response in Markdown format. Keep the response concise, engaging, and friendly.`
        ]
      });

      res.json({ reply: response.text || "I apologize, but I could not formulate a reply at this moment." });

    } catch (error) {
      console.error("Chat Assistant Error:", error);
      res.status(500).json({ error: "Failed to generate AI response. Please try again." });
    }
  });

  // API 5: AI-Powered Issue & History Summarization
  app.post("/api/issues/summarize", async (req, res) => {
    try {
      const { issue, verifications } = req.body;
      const ai = getAI();

      if (!ai) {
        // Mock fallback if Gemini is not configured
        console.log("Mocking issue summary...");
        const votesText = verifications && verifications.length > 0 
          ? `The community has contributed ${verifications.length} verification vote(s).`
          : "No verification votes have been cast yet.";
        return res.json({
          summary: `This is a **${issue.severity} severity** **${issue.category}** report at **${issue.location.address}**. It has been marked as **${issue.status}** and assigned to the **${issue.department || "General Public Works"}** department. ${votesText} **Original Description:** "${issue.description}"`
        });
      }

      const prompt = `Provide a concise, high-level summary of the following community issue report and its verification history.
      Issue Details:
      - Category: ${issue.category}
      - Severity: ${issue.severity}
      - Status: ${issue.status}
      - Department: ${issue.department || "General Public Works"}
      - Priority Index: ${issue.priorityScore}
      - Location: ${issue.location.address} (LAT: ${issue.location.lat}, LNG: ${issue.location.lng})
      - Description: ${issue.description}

      Verification History:
      ${verifications && verifications.length > 0 
        ? verifications.map((v: any) => `- User "${v.userName}" voted to "${v.response}" this report on ${new Date(v.createdAt).toLocaleDateString()}`).join("\n")
        : "No verification votes have been registered yet."
      }

      Requirements:
      1. Deliver a highly polished, professional, and clear 2-3 sentence summary.
      2. Keep it concise, engaging, and focused on key facts: what the issue is, what department is handling it, and the community's verification sentiment.
      3. Format with elegant, clean Markdown text. Use bold accents for readability. Do not use generic greetings, conversational filler, or outer introductory text. Get straight to the summary.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: [prompt],
      });

      res.json({ summary: response.text || "No summary could be generated." });

    } catch (error) {
      console.error("Summarization Error:", error);
      res.status(500).json({ error: "Failed to generate AI summary. Please try again." });
    }
  });

  // Health check endpoint
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", mode: process.env.NODE_ENV });
  });

  // Vite middleware for development vs static asset serving for production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT} [${process.env.NODE_ENV || "development"}]`);
  });
}

startServer();
