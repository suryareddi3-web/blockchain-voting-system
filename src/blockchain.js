const crypto = require('crypto');

class Block {
  constructor(timestamp, candidateId, voterName, previousHash = '') {
    this.timestamp = timestamp;
    this.candidateId = candidateId;
    this.voterName = voterName;
    this.previousHash = previousHash;
    this.currentHash = this.calculateHash();
  }

  calculateHash() {
    const data = `${this.timestamp}|${this.candidateId}|${this.voterName}|${this.previousHash}`;
    return crypto.createHash('sha256').update(data).digest('hex');
  }
}

class Blockchain {
  constructor(blocks = []) {
    this.chain = blocks.length ? blocks : [this.createGenesisBlock()];
  }

  createGenesisBlock() {
    return new Block(new Date().toISOString(), 0, 'genesis', '0');
  }

  getLatestBlock() {
    return this.chain[this.chain.length - 1];
  }

  addBlock(candidateId, voterName, previousHash) {
    const block = new Block(new Date().toISOString(), candidateId, voterName, previousHash);
    this.chain.push(block);
    return block;
  }

  isValidChain() {
    for (let i = 1; i < this.chain.length; i += 1) {
      const current = this.chain[i];
      const previous = this.chain[i - 1];

      if (current.currentHash !== current.calculateHash()) {
        return false;
      }
      if (current.previousHash !== previous.currentHash) {
        return false;
      }
    }
    return true;
  }
}

module.exports = {
  Block,
  Blockchain,
};
