class VoteContract {
  constructor(name, rules = {}, status = 'active', deployedAt = new Date().toISOString()) {
    this.name = name;
    this.rules = rules;
    this.status = status;
    this.deployedAt = deployedAt;
  }

  static fromRecord(record) {
    return new VoteContract(record.name, JSON.parse(record.rules), record.status, record.deployedAt);
  }

  validateVote(candidateId, voter, phase) {
    if (phase !== 'voting') {
      throw new Error('Election phase must be voting to cast ballots.');
    }
    if (this.status !== 'active') {
      throw new Error('Voting contract is not active.');
    }
    if (voter.hasVoted) {
      throw new Error('Voter already cast a vote.');
    }
    if (!this.rules.allowedCandidateIds.includes(candidateId)) {
      throw new Error('Candidate is not part of this contract.');
    }
    return true;
  }
}

module.exports = VoteContract;
