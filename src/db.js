const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongoServer;

async function initDatabase() {
  let uri = process.env.MONGODB_URI;
  if (!uri) {
    mongoServer = await MongoMemoryServer.create();
    uri = mongoServer.getUri();
    console.log('[Dev DB] Using in-memory MongoDB at:', uri);
  } else {
    console.log('[Prod DB] Connecting to MongoDB Atlas...');
  }
  await mongoose.connect(uri);

  const phaseConfig = await Config.findOne({ key: 'phase' });
  if (!phaseConfig) {
    await Config.create({ key: 'phase', value: 'registration' });
  }
}

const voterSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  aadhaarName: { type: String, required: true },
  passwordHash: { type: String, required: true },
  salt: { type: String, required: true },
  token: String,
  email: { type: String, required: true, unique: true },
  phone: { type: String, required: true, unique: true },
  nationalId: { type: String, required: true, unique: true },
  emailToken: String,
  emailOtp: String,
  phoneOtp: String,
  emailOtpExpiry: Date,
  phoneOtpExpiry: Date,
  emailVerified: { type: Number, default: 0 },
  phoneVerified: { type: Number, default: 0 },
  identityVerified: { type: Number, default: 0 },
  hasVoted: { type: Number, default: 0 },
  approved: { type: Number, default: 0 }
});

const configSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: String
});

const candidateSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true },
  name: { type: String, required: true, unique: true }
});

const contractSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true },
  name: String,
  status: String,
  deployedAt: Date,
  rules: String
});

const blockSchema = new mongoose.Schema({
  timestamp: Date,
  candidateId: String,
  voterName: String,
  previousHash: String,
  currentHash: String
});

const auditLogSchema = new mongoose.Schema({
  timestamp: Date,
  action: String,
  actor: String,
  details: String
});

const Voter = mongoose.model('Voter', voterSchema);
const Config = mongoose.model('Config', configSchema);
const Candidate = mongoose.model('Candidate', candidateSchema);
const Contract = mongoose.model('Contract', contractSchema);
const Block = mongoose.model('Block', blockSchema);
const AuditLog = mongoose.model('AuditLog', auditLogSchema);

module.exports = {
  initDatabase,
  Voter, Config, Candidate, Contract, Block, AuditLog
};
