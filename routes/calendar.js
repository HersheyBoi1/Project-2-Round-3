const express = require('express');
const router = express.Router();
const { connectToDB } = require('../models/db');
const { GoogleGenAI } = require('@google/genai');

// Initialize the AI client outside of functions
let aiClient;

async function initializeAI() {
    try {
        // Use the client initialization pattern recommended by Google
        aiClient = new GoogleGenAI({apiKey: process.env.GEMINI_API_KEY});
        console.log("Google Gemini ai init");
    } catch (e) {
        console.error("FATAL: Could not initialize GoogleGenAI. Check GEMINI_API_KEY in .env", e);
    }
}

// Helper to retrieve the models
async function getModels() {
    console.log("Getting Models");
    if (!global.Models) {
        const models = await connectToDB();
        global.Models = models;
    }
    console.log(global.Models);
    return global.Models;
}

function calculateFreeTime(commitments, dayStart, dayEnd) {
    if (commitments.length === 0) return [{ start: dayStart, end: dayEnd }];

    const schedule = commitments.map(c => ({
        start: c.startTime,
        end: c.endTime
    }));
    schedule.sort((a, b) => a.start.getTime() - b.start.getTime());

    const merged = [];
    for (const interval of schedule) {
        if (merged.length === 0 || merged[merged.length - 1].end.getTime() < interval.start.getTime()) {
            merged.push(interval);
        } else {
            merged[merged.length - 1].end = new Date(Math.max(merged[merged.length - 1].end.getTime(), interval.end.getTime()));
        }
    }
    
    const freeSlots = [];
    let currentPointer = dayStart;

    for (const segment of merged) {
        if (segment.start.getTime() > currentPointer.getTime() + 3600000) { 
            freeSlots.push({ start: currentPointer, end: segment.start });
        }
        currentPointer = segment.end;
    }
    if (currentPointer.getTime() < dayEnd.getTime() + 3600000) {
        freeSlots.push({ start: currentPointer, end: dayEnd });
    }
    return freeSlots;
}


// GET /calendar (Dashboard)
router.get('/', async (req, res) => {
    try {
        const { Commitment } = await getModels(); 
        const commitments = await Commitment.find({ userId:global.currentUserID }).sort({ startTime:1 });

        // Set today's date range
        const today = new Date();
        const dayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        const dayEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

        // Run the AI Logic
        const freeSlots = calculateFreeTime(commitments, dayStart, dayEnd);

        // CORRECT: Passing both variables explicitly
        res.render('calendar', { 
            commitments: commitments,
            freeSlots: freeSlots 
        });

    } catch (error) {
        console.error("Error loading calendar:", error);
        res.status(500).render('error', { 
            message: error.message, 
            error: { status: 500 } 
        });
    }
});

// POST /calendar/add (Commitment Creation)
router.post('/add', async (req, res) => {
    console.log("/calendar/add");
    try {
        console.log("try block   /calendar/add");
        const { title, type, startTime, endTime } = req.body;
        const { Commitment } = await getModels();
        
        console.log("creating commitment   /calendar/add");   
        const newCommitment = new Commitment({
            title,
            type,
            startTime: new Date(startTime),
            endTime: new Date(endTime),
            userId: global.currentUserID 
        }).save();

        
        res.redirect('/calendar');
    } catch (e) {
        res.redirect('/calendar?error=Failed to add commitment');
    }
});

// DELETE /calendar/:id
router.delete('/:id', async (req, res) => {
    console.log("DELETING");
    try {
        const { Commitment } = require(global.Models);
        const { id } = req.params;
        console.log(`ID is: $id`);

        const deleted = await Commitment.deleteOne({ _id:id });

        if (deleted) {
            console.log('Successfully deleted commitment');
            res.redirect('/calendar');
        } else {
            console.log('NOT deleted commitment');
            res.status(404).send('Commitment not found.');
        }
    } catch (e) {
        console.error("Error deleting commitment:", e);
        res.status(500).send('Server error while deleting commitment.');
    }
});

// GET /calendar/ai-analyze (THE AI ROUTE)
router.get('/ai-analyze', async (req, res) => {
    initializeAI();
    try {
        if (!aiClient) {
            // If client didn't initialize, return an error immediately
            return res.render('calendar', { 
                aiResponse: "Error: AI Service is not configured. Please check your API key in .env.", 
                commitments: [] 
            });
        }

        const { Commitment } = await getModels();
        const commitments = await Commitment.find({}).sort({startTime: 1});

        // 1. Format schedule for the AI
        let schedulePrompt = "Act as a professional academic planner. Based on the following schedule, create a structured, actionable study plan. Your response MUST be in Markdown. If the schedule is empty, simply say that time is open.";
        
        if (commitments.length > 0) {
            commitments.forEach(c => {
                const startTime = new Date(c.startTime).toLocaleString();
                const endTime = new Date(c.endTime).toLocaleString();
                schedulePrompt += `- ${c.title} (${c.type}): ${startTime} to ${endTime}\n`;
            });
        }

        const aiResponse = await aiClient.interactions.create({
            model: "gemini-3.5-flash-lite",
            input: schedulePrompt
        });

        
        // 3. Pass the response to the template
        res.render('calendar', { 
            aiResponse: aiResponse.text, 
            commitments: commitments // Pass this so the UI shows the list even if the AI fails
        });

    } catch (error) {
        console.error("Gemini API Error:", error);
        // Fallback message to handle network issues or bad API keys
        res.render('calendar', { 
            aiResponse: "Sorry, the AI Planner is currently offline. Please check your API Key or try again later." 
        });
    }
});

module.exports = router;
