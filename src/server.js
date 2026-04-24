const express = require('express');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');
const { initDatabase } = require('./db');
const apiRouter = require('./routes/api');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.set('io', io);
const port = process.env.PORT || 3000;

app.use(express.json());
app.use(helmet({
  contentSecurityPolicy: false, // allow basic inline scripts for the frontend if needed
}));

// Apply basic rate limiting to API routes
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // Limit each IP to 200 requests per `window` (here, per 15 minutes)
  message: 'Too many requests from this IP, please try again after 15 minutes'
});
// app.use('/api', apiLimiter); // Disabled for local testing

app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/api', apiRouter);

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

initDatabase();

io.on('connection', (socket) => {
  console.log('Realtime client connected:', socket.id);
  socket.on('disconnect', () => {
    console.log('Realtime client disconnected:', socket.id);
  });
});

// Global Error Handler to prevent app crashes on unhandled errors
app.use((err, req, res, next) => {
  console.error('[Global Error]', err.stack);
  res.status(500).json({ success: false, error: 'Internal Server Error. Please try again later.' });
});

// Catch unhandled synchronous exceptions
process.on('uncaughtException', (err) => {
  console.error('[Uncaught Exception]', err.message);
  // Optional: Do not crash immediately for minor anomalies in dev, but in prod you may want to exit(1) via pm2
});

// Catch unhandled Promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('[Unhandled Rejection]', reason);
});

initDatabase().then(() => {
  server.listen(port, () => {
    console.log(`Blockchain voting system running at http://localhost:${port}`);
  });
}).catch(err => {
  console.error('[Startup Error] Database failed to initialize:', err);
  process.exit(1);
});
