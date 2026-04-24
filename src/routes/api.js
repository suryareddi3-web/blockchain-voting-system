const express = require('express');
const { Voter, Config, Candidate, Contract, Block, AuditLog } = require('../db');
const { Block: ChainBlock, Blockchain } = require('../blockchain');
const VoteContract = require('../contract');
const { generateSalt, hashPassword, createToken } = require('../auth');
const { generateRandomToken, generateOtp, sendVerificationEmail, sendSmsOtp } = require('../notify');

const router = express.Router();
const ADMIN_SECRET = process.env.ADMIN_SECRET || 'admin1234';
const VALID_PHASES = ['registration', 'voting', 'finished'];

async function logAction(action, actor = 'system', details = '') {
  await AuditLog.create({
    timestamp: new Date(),
    action,
    actor,
    details
  });
}

function emitEvent(req, event, payload = {}) {
  const io = req && req.app && req.app.get('io');
  if (io) io.emit(event, payload);
}

function getRequestToken(req) {
  const header = req.headers.authorization || '';
  const parts = header.split(' ');
  return parts.length === 2 && parts[0] === 'Bearer' ? parts[1] : null;
}

router.get('/phase', async (req, res) => {
  try {
    const row = await Config.findOne({ key: 'phase' });
    res.json({ success: true, phase: row ? row.value : 'registration' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/phase', async (req, res) => {
  try {
    const { phase, adminSecret } = req.body;
    if (adminSecret !== ADMIN_SECRET) return res.status(403).json({ success: false, error: 'Admin secret required.' });
    if (!VALID_PHASES.includes(phase)) return res.status(400).json({ success: false, error: 'Invalid Phase.' });
    
    await Config.findOneAndUpdate({ key: 'phase' }, { value: phase }, { upsert: true });
    await logAction('phase_change', 'admin', `phase=${phase}`);
    emitEvent(req, 'phase-changed', { phase });
    res.json({ success: true, phase });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/voter', async (req, res) => {
  try {
    const { name, aadhaarName, password, email, phone, nationalId } = req.body;
    const phaseRow = await Config.findOne({ key: 'phase' });
    if (phaseRow && phaseRow.value !== 'registration') return res.status(403).json({ success: false, error: 'Only active during registration.' });

    const salt = generateSalt();
    const passwordHash = hashPassword(password, salt);
    const token = createToken();
    const emailToken = generateRandomToken();
    const emailOtp = generateOtp();
    const phoneOtp = generateOtp();
    
    await Voter.create({ 
      name, aadhaarName, passwordHash, salt, token, email, phone, nationalId, 
      emailToken, emailOtp, phoneOtp 
    });
    
    await logAction('register_voter', name, 'voter registered');
    emitEvent(req, 'voter-registered', { name });
    res.json({ success: true, token, verification: { emailSent: true, smsSent: true } });
  } catch (error) {
    if (error.code === 11000) {
      if (error.message.includes('email_1')) return res.status(409).json({ success: false, error: 'A user with this Email already exists.' });
      if (error.message.includes('phone_1')) return res.status(409).json({ success: false, error: 'A user with this Phone already exists.' });
      if (error.message.includes('nationalId_1')) return res.status(409).json({ success: false, error: 'A user with this Aadhaar Number already exists.' });
      if (error.message.includes('name_1')) return res.status(409).json({ success: false, error: 'A user with this Name already exists.' });
      return res.status(409).json({ success: false, error: 'A user with the same details already exists.' });
    }
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { name, password } = req.body;
    const voter = await Voter.findOne({ name });
    if (!voter) return res.status(404).json({ success: false, error: 'Voter not found.' });
    
    const hash = hashPassword(password, voter.salt);
    if (hash !== voter.passwordHash) return res.status(401).json({ success: false, error: 'Invalid credentials.' });
    
    const token = createToken();
    voter.token = token;
    await voter.save();
    
    const voterObj = voter.toObject();
    delete voterObj.passwordHash; delete voterObj.salt; delete voterObj.emailToken; delete voterObj.phoneOtp; delete voterObj.emailOtp;
    
    res.json({ success: true, token, voter: voterObj });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/me', async (req, res) => {
  try {
    const token = getRequestToken(req);
    if (!token) return res.status(401).json({ success: false });
    const voter = await Voter.findOne({ token }).select('id name aadhaarName email phone nationalId emailVerified phoneVerified identityVerified approved hasVoted');
    if (!voter) return res.status(401).json({ success: false });
    
    const voterObj = voter.toObject();
    voterObj.id = voterObj._id;
    res.json({ success: true, voter: voterObj });
  } catch (error) {
    res.status(500).json({ success: false });
  }
});

router.post('/voter/send-email-otp', async (req, res) => {
  try {
    const { email } = req.body;
    const v = await Voter.findOne({ email });
    if (!v) return res.status(404).json({ success: false, error: 'Email not registered.' });
    
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiry = new Date(Date.now() + 10 * 60000); // 10 minutes
    
    v.emailOtp = otp;
    v.emailOtpExpiry = expiry;
    await v.save();
    
    console.log(`[SIMULATED EMAIL] Sent to ${email}: Your Email OTP is ${otp}`);
    
    res.json({ success: true, message: 'OTP sent to your email! (Check Terminal for test code)' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/voter/send-phone-otp', async (req, res) => {
  try {
    const { phone } = req.body;
    const v = await Voter.findOne({ phone });
    if (!v) return res.status(404).json({ success: false, error: 'Phone number not registered.' });
    
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiry = new Date(Date.now() + 10 * 60000); // 10 minutes
    
    v.phoneOtp = otp;
    v.phoneOtpExpiry = expiry;
    await v.save();

    console.log(`[SIMULATED SMS] Sent to ${phone}: Your SMS OTP is ${otp}`);

    res.json({ success: true, message: 'OTP sent to your phone! (Check Terminal for test code)' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/voter/verify-email', async (req, res) => {
  try {
    const { email, otp } = req.body;
    const v = await Voter.findOne({ email });
    
    if (!v) return res.status(404).json({ success: false, error: 'Email not found.' });
    if (v.emailVerified) return res.json({ success: true, message: 'Email already verified.' });
    
    if (v.emailOtp !== otp) return res.status(400).json({ success: false, error: 'Invalid OTP Code.' });
    if (!v.emailOtpExpiry || new Date() > v.emailOtpExpiry) {
      return res.status(400).json({ success: false, error: 'OTP has expired! Please send a new one.' });
    }
    
    v.emailVerified = 1;
    v.emailOtp = null;
    await v.save();
    res.json({ success: true, message: 'Email Verified Successfully!' });
  } catch(error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/voter/verify-phone', async (req, res) => {
  try {
    const { phone, otp } = req.body;
    const v = await Voter.findOne({ phone });
    
    if (!v) return res.status(404).json({ success: false, error: 'Phone number not found.' });
    if (v.phoneVerified) return res.json({ success: true, message: 'Phone already verified.' });
    
    if (v.phoneOtp !== otp) return res.status(400).json({ success: false, error: 'Invalid SMS OTP Code.' });
    if (!v.phoneOtpExpiry || new Date() > v.phoneOtpExpiry) {
      return res.status(400).json({ success: false, error: 'SMS OTP has expired! Please send a new one.' });
    }
    
    v.phoneVerified = 1;
    v.phoneOtp = null;
    await v.save();
    res.json({ success: true, message: 'Phone Number Verified Successfully!' });
  } catch(error) {
    res.status(500).json({ success: false });
  }
});

router.post('/voter/approve', async (req, res) => {
  try {
    const { voterName, adminSecret } = req.body;
    if (adminSecret !== ADMIN_SECRET) return res.status(403).json({ success: false });
    
    await Voter.updateOne({ name: voterName }, { approved: 1, identityVerified: 1 });
    await logAction('approve_voter', voterName, 'Admin verified physical identity');
    emitEvent(req, 'voter-approved');
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false });
  }
});

router.post('/contract/deploy', async (req, res) => {
  try {
    if (req.body.adminSecret !== ADMIN_SECRET) return res.status(403).json({ success: false });
    const name = req.body.name || 'VoteContract';
    const cands = await Candidate.find();
    const allowed = cands.map(c => String(c.id));
    
    const maxContract = await Contract.findOne().sort('-id');
    const nextId = maxContract && maxContract.id ? maxContract.id + 1 : 1;

    await Contract.create({
      id: nextId,
      name, 
      status: 'active', 
      deployedAt: new Date(), 
      rules: JSON.stringify({ allowedCandidateIds: allowed })
    });
    emitEvent(req, 'contract-deployed');
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false });
  }
});

router.get('/admin/overview', async (req, res) => {
  try {
    if (req.query.adminSecret !== ADMIN_SECRET) return res.status(403).json({ success: false });
    const p = await Config.findOne({ key: 'phase' });
    const voters = await Voter.countDocuments();
    const approvedVoters = await Voter.countDocuments({ approved: 1 });
    const candidates = await Candidate.countDocuments();
    const votes = await Block.countDocuments();
    
    res.json({ 
      success: true, 
      overview: { 
        phase: p ? p.value : 'registration', 
        voters, 
        approvedVoters, 
        verifiedVoters: approvedVoters, 
        candidates, 
        votes 
      }
    });
  } catch (e) {
    res.status(500).json({ success: false });
  }
});

router.get('/audit', async (req, res) => {
  if (req.query.adminSecret !== ADMIN_SECRET) return res.status(403).json({ success: false });
  const logs = await AuditLog.find().sort('-_id').limit(200);
  res.json({ success: true, logs });
});

router.get('/candidates', async (req, res) => {
  try {
    const candidates = await Candidate.find();
    res.json({ success: true, candidates });
  } catch (e) {
    res.status(500).json({ success: false });
  }
});

router.post('/candidate', async (req, res) => {
  try {
    if (req.body.adminSecret !== ADMIN_SECRET) return res.status(403).json({ success: false });
    
    const maxCand = await Candidate.findOne().sort('-id');
    const nextId = maxCand && maxCand.id ? maxCand.id + 1 : 1;
    
    await Candidate.create({ id: nextId, name: req.body.name.trim() });
    
    emitEvent(req, 'candidates-updated');
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false });
  }
});

router.get('/results', async (req, res) => {
  try {
    const candidates = await Candidate.find();
    const results = [];
    for (const c of candidates) {
      const v = await Block.countDocuments({ candidateId: String(c.id) });
      results.push({ candidateId: String(c.id), name: c.name, votes: v });
    }
    res.json({ success: true, results });
  } catch (e) {
    res.status(500).json({ success: false });
  }
});

router.post('/vote', async (req, res) => {
  try {
    const v = await Voter.findOne({ token: getRequestToken(req) });
    if (!v) return res.status(401).json({ success: false, error: 'Unauthorized.' });
    if (!v.approved) return res.status(403).json({ success: false, error: 'Voter not approved.' });
    if (v.hasVoted) return res.status(403).json({ success: false, error: 'Double-voting rejected.' });

    const p = await Config.findOne({ key: 'phase' });
    if (!p || p.value !== 'voting') return res.status(403).json({ success: false, error: 'Phase is not active.' });
    
    // Simple blockchain ledger emulation for local testing
    const last = await Block.findOne().sort('-_id');
    const prevHash = last ? last.currentHash : "0000000000";
    const ts = new Date();
    const currHash = ts.toISOString() + req.body.candidateId; // fake hash for mock
    
    await Block.create({
      timestamp: ts,
      candidateId: String(req.body.candidateId),
      voterName: v.name,
      previousHash: prevHash,
      currentHash: currHash
    });
    
    v.hasVoted = 1;
    await v.save();
    
    await logAction('cast_vote', v.name, `candidateId=${req.body.candidateId}`);
    emitEvent(req, 'vote-cast');
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

router.get('/chain', async (req, res) => {
  const chain = await Block.find();
  res.json({ success: true, chain });
});

router.get('/contract', async (req, res) => {
  const c = await Contract.findOne().sort('-id');
  res.json({ success: true, contract: c ? { name: c.name, rules: JSON.parse(c.rules) } : null });
});

module.exports = router;
