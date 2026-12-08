const { PrismaClient } = require('@prisma/client');

// One client for the whole app: each PrismaClient opens its own connection pool,
// and on Vercel a client per file used up the database's connections quickly.
module.exports = new PrismaClient();
