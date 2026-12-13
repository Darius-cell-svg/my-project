const app = require('./app');
const config = require('./config');

const server = app.listen(config.port, () => {
  console.log(` Server: http://localhost:${config.port}`);
  console.log(` Swagger: http://localhost:${config.port}/api/docs`);
});

const shutdown = (signal) => {
  console.log(`${signal} received, shutting down...`);
  server.close(() => process.exit(0));
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));