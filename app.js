var createError = require('http-errors');
var express = require('express');
var path = require('path');
var cookieParser = require('cookie-parser');
var logger = require('morgan');
require("dotenv").config();
const { connectToDB } = require('./models/db');
const { GoogleGenAI } = require('@google/genai');


var indexRouter = require('./routes/index');
var usersRouter = require('./routes/users');
var calendarRouter = require('./routes/calendar');

var app = express();
(async () => {
  try {
    await connectToDB();
    console.log('Database initialized');
  } catch (error) {
    console.error('Failed to start database:', error);
  }
})();

// Middleware for parsing JSON bodies
app.use(express.json()); 
app.use(express.urlencoded({ extended: true }));

// view engine setup
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));


// 1. Global API Routes (placed BEFORE page routes)
app.use('/api', async (req, res, next) => {
    const { message } = req.body;

    try {
        // Use the AI service directly here
        const ai = new GoogleGenAI(process.env.GEMINI_API_KEY);
        const model = ai.interactions.create({
            model: "gemini-3.5-flash-lite",
            input: message
        });
        console.log((await model).output_text)
        res.json({ response: (await model).output_text });

    } catch (error) {
        console.error("AI API Error:", error);
        res.status(500).json({ response: "Error connecting to AI service." });
    }
});


app.use('/', indexRouter);
app.use('/users', usersRouter);
app.use('/calendar', calendarRouter);

// Catch 404 and forward to error handler
app.use(function(req, res, next) {
  next(createError(404));
});

app.use((err, req, res, next) => {
  // Pass guaranteed variables, even if they are empty
  res.render('error', { 
    message: err.message || "An unexpected server error occurred.", 
    error: { 
        status: err.status || 500, 
        stack: err.stack || "No detailed error trace available." 
    } 
  });
});

app.post('/api/chat', async (req, res) => {
    try {
        const { message, commitments } = req.body;
        
        const ai = new GoogleGenAI(process.env.GEMINI_API_KEY);

        const schedulePrompt = `Act as a professional academic planner. Based on the following schedule, create a structured, actionable study plan in Markdown format. 
        Schedule: ${JSON.stringify(commitments)}
        User Query: ${message}`;
        
        // The AI call
        const response = await ai.models.generateContent({
            model: "gemini-3.5-flash-lite",
            contents: [{ 
                role: "user", 
                parts: [{ text: schedulePrompt}] 
            }] 
        });
        
        // Send the result back to the client
        res.json({ response: response.text });

    } catch (error) {
        console.error("Gemini API Error:", error);
        res.status(500).json({ response: "An error occurred while talking to the AI." });
    }
});



module.exports = app;
