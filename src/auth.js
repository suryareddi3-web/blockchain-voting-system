const crypto = require('crypto');

function generateSalt() {
  return crypto.randomBytes(16).toString('hex');
}

function hashPassword(password, salt) {
  return crypto
    .pbkdf2Sync(password, salt, 310000, 32, 'sha256')
    .toString('hex');
}

function createToken() {
  return crypto.randomBytes(24).toString('hex');
}

module.exports = {
  generateSalt,
  hashPassword,
  createToken,
};
