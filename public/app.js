const AUTO_REFRESH_MS = 10000;
let socket;
let currentVoter = null;

function initRealtime() {
  if (typeof io === 'undefined') {
    console.warn('Socket.io client is not loaded yet. Realtime updates will be disabled.');
    return;
  }

  socket = io();

  socket.on('connect', () => {
    showStatus('Realtime connected. Live vote updates enabled.');
  });

  socket.on('disconnect', () => {
    showStatus('Realtime disconnected. Trying to reconnect...', true);
  });

  socket.on('phase-changed', (data) => {
    if (data && data.phase) {
      refreshPhase();
      showStatus(`Phase changed to ${data.phase}.`);
    }
  });

  socket.on('contract-deployed', () => {
    refreshContract();
    showStatus('Voting contract deployed.');
  });

  socket.on('candidates-updated', () => {
    refreshCandidates();
    showStatus('Candidate list updated.');
  });

  socket.on('vote-cast', () => {
    refreshResults();
    refreshChain();
    updateCurrentUser();
    showStatus('A new vote was cast. Results are live.');
  });

  socket.on('results-updated', () => {
    refreshResults();
  });

  socket.on('chain-updated', () => {
    refreshChain();
  });

  socket.on('voter-approved', () => {
    updateCurrentUser();
    showStatus('A voter was approved.');
  });

  socket.on('voter-email-verified', () => {
    updateCurrentUser();
    showStatus('A voter verified email successfully.');
  });

  socket.on('voter-phone-verified', () => {
    updateCurrentUser();
    showStatus('A voter verified phone successfully.');
  });

  socket.on('voter-verification-resent', () => {
    showStatus('Verification codes resent. Please check the email link or phone OTP.');
  });

  socket.on('profile-updated', () => {
    updateCurrentUser();
    showStatus('Voter profile updated.');
  });

  socket.on('voter-logged-in', () => {
    updateCurrentUser();
    showStatus('A voter logged in.');
  });

  socket.on('audit-updated', () => {
    if (document.getElementById('adminSecret').value.trim()) {
      refreshAuditLog();
    }
  });
}

function getAuthToken() {
  return localStorage.getItem('voterToken');
}

async function request(endpoint, method = 'GET', body) {
  try {
    const headers = { 'Content-Type': 'application/json' };
    const token = getAuthToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const options = { method, headers };
    if (body) options.body = JSON.stringify(body);

    const response = await fetch(`/api/${endpoint}`, options);
    return response.json();
  } catch (error) {
    return { success: false, error: 'Server error. Please try again later.' };
  }
}

function showStatus(message, isError = false) {
  const status = document.getElementById('status');
  status.textContent = message;
  status.className = isError ? 'status error' : 'status success';
}

function getQueryParams() {
  const params = {};
  const query = window.location.search.substring(1);
  if (!query) return params;
  query.split('&').forEach((pair) => {
    const [key, value] = pair.split('=');
    if (key) {
      params[decodeURIComponent(key)] = decodeURIComponent(value || '');
    }
  });
  return params;
}

function applyQueryParams() {
  const params = getQueryParams();
  if (params.phone) {
    const phoneField = document.getElementById('registerPhone');
    const verifyPhoneField = document.getElementById('verifyPhoneNumber');
    if (phoneField && !phoneField.value) phoneField.value = params.phone;
    if (verifyPhoneField && !verifyPhoneField.value) verifyPhoneField.value = params.phone;
    showStatus('Phone number prefilled from URL query string.');
  }
  if (params.email) {
    const emailField = document.getElementById('registerEmail');
    if (emailField && !emailField.value) emailField.value = params.email;
  }
}

function updateUserStatus(message) {
  const status = document.getElementById('userStatus');
  if (status) {
    status.textContent = message;
  }
}

function showRegistrationNotification(message, isError = false) {
  const notification = document.getElementById('registrationNotification');
  notification.textContent = message;
  notification.className = isError ? 'status error' : 'status success';
  notification.classList.remove('hidden');
}

function showVerificationDetails(message) {
  const details = document.getElementById('verificationDetails');
  details.innerHTML = message;
  details.classList.remove('hidden');
}

function hideVerificationDetails() {
  const details = document.getElementById('verificationDetails');
  details.classList.add('hidden');
  details.innerHTML = '';
}

function hideRegistrationNotification() {
  const notification = document.getElementById('registrationNotification');
  notification.classList.add('hidden');
  notification.textContent = '';
  hideVerificationDetails();
}

function showPopup(message) {
  const popupOverlay = document.getElementById('popupOverlay');
  const popupMessage = document.getElementById('popupMessage');
  if (popupOverlay && popupMessage) {
    popupMessage.textContent = message;
    popupOverlay.classList.remove('hidden');
  }
}

function hidePopup() {
  const popupOverlay = document.getElementById('popupOverlay');
  if (popupOverlay) {
    popupOverlay.classList.add('hidden');
  }
}

function showUserDashboard(voter) {
  const dashboard = document.getElementById('userDashboard');
  const authSection = document.getElementById('authSection');
  dashboard.classList.remove('hidden');
  authSection.classList.add('hidden');
  currentVoter = voter;

  document.getElementById('dashboardWelcome').textContent = `Welcome ${voter.name}.`;
  const info = document.getElementById('dashboardInfo');
  info.innerHTML = `
    <p>Your account is ${voter.approved ? '<strong>approved</strong>' : '<strong>pending approval</strong>'}.</p>
    <p>Vote cast: ${voter.hasVoted ? '<strong>yes</strong>' : '<strong>no</strong>'}.</p>
    <p>Email verified: ${voter.emailVerified ? '<strong>yes</strong>' : '<strong>not yet</strong>'}.</p>
    <p>Phone verified: ${voter.phoneVerified ? '<strong>yes</strong>' : '<strong>not yet</strong>'}.</p>
  `;

  const profile = document.getElementById('dashboardProfileDetails');
  profile.innerHTML = `
    <p><strong>Voter Name:</strong> ${voter.name}</p>
    <p><strong>Aadhaar Name:</strong> ${voter.aadhaarName}</p>
    <p><strong>Email:</strong> ${voter.email}</p>
    <p><strong>Phone:</strong> ${voter.phone}</p>
    <p><strong>Aadhaar Number:</strong> ${voter.nationalId}</p>
  `;
  const verifyPhoneNumber = document.getElementById('verifyPhoneNumber');
  if (verifyPhoneNumber) {
    verifyPhoneNumber.value = voter.phone || '';
  }

  toggleProfileEditForm(false);
  refreshElections();
}

function hideUserDashboard() {
  const dashboard = document.getElementById('userDashboard');
  const authSection = document.getElementById('authSection');
  dashboard.classList.add('hidden');
  authSection.classList.remove('hidden');
}

function updateLoginUI(data) {
  if (data && data.success) {
    showUserDashboard(data.voter);
  } else {
    hideUserDashboard();
  }
}

async function refreshCandidates() {
  const data = await request('candidates');
  const selects = [
    document.getElementById('candidateSelect'),
    document.getElementById('dashboardCandidateSelect'),
  ].filter(Boolean);
  selects.forEach((select) => {
    select.innerHTML = '';
    if (data.success) {
      if (data.candidates.length === 0) {
        const empty = document.createElement('option');
        empty.textContent = 'No candidates available';
        empty.value = '';
        select.appendChild(empty);
        return;
      }
      data.candidates.forEach((candidate) => {
        const option = document.createElement('option');
        option.value = candidate.id;
        option.textContent = candidate.name;
        select.appendChild(option);
      });
    }
  });
}

async function refreshResults() {
  const data = await request('results');
  const resultsList = document.getElementById('resultsList');
  resultsList.innerHTML = '';
  if (data.success) {
    if (data.results.length === 0) {
      const item = document.createElement('li');
      item.textContent = 'No votes yet. Encourage participation!';
      resultsList.appendChild(item);
      return;
    }
    data.results.forEach((result) => {
      const item = document.createElement('li');
      item.textContent = `${result.name}: ${result.votes} vote(s)`;
      resultsList.appendChild(item);
    });
  }
}

async function refreshChain() {
  const data = await request('chain');
  const chainView = document.getElementById('chainView');
  if (data.success) {
    chainView.textContent = JSON.stringify(data.chain, null, 2);
  }
}

async function refreshPhase() {
  const data = await request('phase');
  if (data.success) {
    document.getElementById('phaseSelect').value = data.phase;
    document.getElementById('phaseInfo').textContent = `Current phase: ${data.phase}`;
  }
}

async function refreshContract() {
  const data = await request('contract');
  const contractStatus = document.getElementById('contractStatus');
  if (data.success && data.contract) {
    contractStatus.textContent = `Contract '${data.contract.name}' deployed at ${data.contract.deployedAt}. Status: ${data.contract.status}.`;
  } else if (data.success) {
    contractStatus.textContent = 'No voting contract deployed yet.';
  } else {
    contractStatus.textContent = data.error || 'Failed to load contract.';
  }
}

async function refreshAuditLog() {
  const adminSecret = document.getElementById('adminSecret').value.trim();
  const auditLog = document.getElementById('auditLog');
  auditLog.innerHTML = '';
  if (!adminSecret) {
    auditLog.innerHTML = '<div class="info-text">Enter admin secret to display audit logs.</div>';
    return;
  }
  try {
    const response = await fetch(`/api/audit?adminSecret=${encodeURIComponent(adminSecret)}`);
    const data = await response.json();
    if (data.success) {
      if (data.logs.length === 0) {
        auditLog.innerHTML = '<div class="info-text">No audit records yet.</div>';
        return;
      }
      data.logs.forEach((log) => {
        const entry = document.createElement('div');
        entry.textContent = `${log.timestamp} — ${log.action} by ${log.actor}: ${log.details}`;
        auditLog.appendChild(entry);
      });
    } else {
      auditLog.innerHTML = `<div class="info-text">${data.error || 'Unable to load audit logs.'}</div>`;
    }
  } catch (error) {
    auditLog.innerHTML = '<div class="info-text">Network issue while loading audit log.</div>';
  }
}

async function refreshElections() {
  const data = await request('elections');
  if (!data.success) {
    document.getElementById('dashboardElectionInfo').textContent = 'Unable to load election details.';
    return;
  }
  const electionInfo = document.getElementById('dashboardElectionInfo');
  electionInfo.innerHTML = data.elections
    .map(
      (election) => `<p><strong>${election.name} ${election.year}</strong> (${election.type}) on ${election.date}. ${election.description} Status: ${election.status}. Eligible: ${election.eligible}.</p>`
    )
    .join('');

  const partyList = document.getElementById('dashboardPartyList');
  partyList.innerHTML = '';
  data.parties.forEach((party) => {
    const item = document.createElement('li');
    item.innerHTML = `<strong>${party.symbol}</strong> ${party.name} — ${party.leader || 'Leader unknown'} (${party.alliance || 'No alliance'})`;
    partyList.appendChild(item);
  });
}

async function refreshElectionHistory() {
  const historyList = document.getElementById('historyList');
  const data = await request('election-history');
  if (!data.success) {
    historyList.innerHTML = data.error || 'Unable to load election history.';
    return;
  }

  historyList.innerHTML = data.history
    .map((election) => {
      const parties = election.parties
        .map((party) => `<li>${party.name} (${party.abbreviation || 'N/A'}): ${party.seatsWon} seats, ${party.voteShare}%</li>`)
        .join('');
      const constituencies = election.constituencies
        .map(
          (constituency) => `<div class="history-card"><h4>${constituency.name} — ${constituency.district}</h4><p>Turnout ${constituency.turnoutPercent}% of ${constituency.totalElectors} electors.</p><ul>${constituency.results
            .map((result) => `<li>${result.position}. ${result.candidate} (${result.party}): ${result.votes} votes, ${result.percentage}%</li>`)
            .join('')}</ul></div>`
        )
        .join('');
      return `<div class="history-card"><h3>${election.name} ${election.year}</h3><p>${election.type} • ${election.startDate} to ${election.endDate} • ${election.status}</p><p>${election.description}</p><p><strong>Total seats:</strong> ${election.totalSeats}, <strong>Turnout:</strong> ${election.turnoutPercent}%</p><p><strong>Winning party:</strong> ${election.winningParty}</p><p><strong>Summary:</strong> ${election.notes}</p><h4>Top parties</h4><ul>${parties}</ul>${constituencies}</div>`;
    })
    .join('');
}

function saveToken(token) {
  localStorage.setItem('voterToken', token);
}

function clearToken() {
  localStorage.removeItem('voterToken');
}

async function updateCurrentUser() {
  const data = await request('me');
  if (data.success) {
    const approvedText = data.voter.approved ? 'approved' : 'pending approval';
    const emailText = data.voter.emailVerified ? 'email verified' : 'email pending';
    const phoneText = data.voter.phoneVerified ? 'phone verified' : 'phone pending';
    updateUserStatus(`Logged in as ${data.voter.name}. Voted: ${data.voter.hasVoted ? 'yes' : 'no'}. ${approvedText}. ${emailText}. ${phoneText}.`);
    showUserDashboard(data.voter);
  } else {
    updateUserStatus('Not logged in.');
    hideUserDashboard();
  }
}

async function handleRegister() {
  hideRegistrationNotification();
  const name = document.getElementById('registerName').value.trim();
  const aadhaarName = document.getElementById('registerAadhaarName').value.trim();
  const password = document.getElementById('registerPassword').value.trim();
  const email = document.getElementById('registerEmail').value.trim();
  const phone = document.getElementById('registerPhone').value.trim();
  const nationalId = document.getElementById('registerNationalId').value.trim();

  if (!name || !aadhaarName || !password || !email || !phone || !nationalId) {
    showPopup('All registration fields are required.');
    return;
  }
  if (name.toLowerCase() !== aadhaarName.toLowerCase()) {
    showPopup('Error: The Username you entered does NOT match the name on your Aadhaar card. Please match them exactly.');
    return;
  }
  if (!/^\d{10}$/.test(phone)) {
    showPopup('Phone number must be exactly 10 digits.');
    return;
  }
  if (!/^\d{12}$/.test(nationalId)) {
    showPopup('Aadhaar number must be exactly 12 digits.');
    return;
  }
  if (!/.*[A-Z].*/.test(password) || !/.*[0-9].*/.test(password) || !/.*[!@#$%^&*(),.?":{}|<>].*/.test(password) || password.length < 8) {
    showPopup('Your password does not meet the requirements: It must have at least 1 Capital Letter, 1 Number, and 1 Special Character.');
    return;
  }

  const data = await request('voter', 'POST', { name, aadhaarName, password, email, phone, nationalId });
  if (data.success) {
    document.getElementById('registerPassword').value = '';
    // Store token globally if successful so verify tab knows who we are without logging in twice
    localStorage.setItem('voterToken', data.token);
    hideRegistrationNotification();
    showPopup('Registration successful! Please verify your email and phone below to complete account activation.');
    showStatus('Registration successful. Follow email and SMS verification to continue.');
    switchAuthTab('verify'); // switch to verify tab automatically
  } else {
    showPopup(data.error || 'Failed to register voter.');
  }
}

async function handleSendEmailOtp() {
  const email = document.getElementById('verifyEmailAddress').value.trim();
  if (!email) return showPopup('Please enter your email address first.');
  showStatus('Requesting Email OTP...', false);
  const data = await request('voter/send-email-otp', 'POST', { email });
  if (data.success) { showPopup(data.message); }
  else { showPopup(data.error || 'Failed to send Email OTP.'); }
}

async function handleSendPhoneOtp() {
  const phone = document.getElementById('verifyPhoneNumber').value.trim();
  if (!phone) return showPopup('Please enter your phone number first.');
  showStatus('Requesting SMS OTP...', false);
  const data = await request('voter/send-phone-otp', 'POST', { phone });
  if (data.success) { showPopup(data.message); }
  else { showPopup(data.error || 'Failed to send SMS OTP.'); }
}

async function handleVerifyEmail() {
  const email = document.getElementById('verifyEmailAddress').value.trim();
  const otp = document.getElementById('verifyEmailOtp').value.trim();
  if (!email || !otp) {
    showPopup('Email Address and OTP are required.');
    return;
  }
  const data = await request('voter/verify-email', 'POST', { email, otp });
  if (data.success) {
    showPopup(data.message || 'Email verified successfully.');
    document.getElementById('verifyEmailOtp').value = '';
    updateCurrentUser();
  } else {
    showPopup(data.error || 'Failed to verify email.');
  }
}

async function handleVerifyPhone() {
  const phone = document.getElementById('verifyPhoneNumber').value.trim();
  const otp = document.getElementById('verifyPhoneCode').value.trim();
  if (!phone || !otp) {
    showPopup('Phone Number and SMS OTP are required.');
    return;
  }
  const data = await request('voter/verify-phone', 'POST', { phone, otp });
  if (data.success) {
    showPopup(data.message || 'Phone verified successfully.');
    document.getElementById('verifyPhoneCode').value = '';
    updateCurrentUser();
  } else {
    showPopup(data.error || 'Failed to verify phone code.');
  }
}

async function handleResendVerification() {
  const email = document.getElementById('registerEmail').value.trim();
  const phone = document.getElementById('registerPhone').value.trim();
  if (!email || !phone) {
    showStatus('Email and phone are required to resend verification.', true);
    return;
  }
  const data = await request('voter/resend-verification', 'POST', { email, phone });
  if (data.success) {
    let message = data.message || 'Verification resent successfully.';
    let verificationInfo = '';
    if (data.verification) {
      if (data.verification.emailLink) {
        verificationInfo += `<p>Email verification link: <code>${data.verification.emailLink}</code></p>`;
      }
      if (data.verification.smsOtp) {
        verificationInfo += `<p>SMS OTP code: <strong>${data.verification.smsOtp}</strong></p>`;
      }
      if (verificationInfo) {
        showVerificationDetails(`<strong>Verification details generated by the server:</strong>${verificationInfo}`);
      }
    }
    if (phone) {
      document.getElementById('verifyPhoneNumber').value = phone;
    }
    showStatus(message);
  } else {
    showStatus(data.error || 'Failed to resend verification.', true);
  }
}

async function handleSendEmailVerification() {
  const email = document.getElementById('registerEmail').value.trim();
  if (!email) {
    showStatus('Email is required to send verification.', true);
    return;
  }
  const data = await request('voter/send-verification', 'POST', { email });
  if (data.success) {
    let message = 'Email verification sent.';
    let details = '';
    if (data.verification && data.verification.emailLink) {
      details += `<p>Email verification link: <code>${data.verification.emailLink}</code></p>`;
    }
    if (details) {
      showVerificationDetails(`<strong>Email verification details:</strong>${details}`);
    }
    showStatus(message);
  } else {
    showStatus(data.error || 'Failed to send email verification.', true);
  }
}

async function handleSendPhoneVerification() {
  const phone = document.getElementById('registerPhone').value.trim();
  if (!phone) {
    showStatus('Phone number is required to send OTP.', true);
    return;
  }
  const data = await request('voter/send-verification', 'POST', { phone });
  if (data.success) {
    let message = 'SMS OTP sent.';
    let details = '';
    if (data.verification && data.verification.smsOtp) {
      details += `<p>SMS OTP code: <strong>${data.verification.smsOtp}</strong></p>`;
    }
    if (details) {
      showVerificationDetails(`<strong>SMS verification details:</strong>${details}`);
    }
    document.getElementById('verifyPhoneNumber').value = phone;
    showStatus(message);
  } else {
    showStatus(data.error || 'Failed to send SMS OTP.', true);
  }
}

async function handleLogin() {
  const name = document.getElementById('loginName').value.trim();
  const password = document.getElementById('loginPassword').value.trim();
  if (!name || !password) {
    showStatus('Name and password are required.', true);
    return;
  }
  const data = await request('login', 'POST', { name, password });
  if (data.success) {
    saveToken(data.token);
    showStatus('Logged in successfully.');
    document.getElementById('loginName').value = '';
    document.getElementById('loginPassword').value = '';
    updateCurrentUser();
  } else {
    showStatus(data.error || 'Login failed.', true);
  }
}

function handleLogout() {
  clearToken();
  currentVoter = null;
  hideUserDashboard();
  updateUserStatus('Not logged in.');
  showStatus('Logged out.');
}

function toggleProfileEditForm(show = false) {
  const form = document.getElementById('dashboardEditForm');
  if (!form) return;
  form.classList.toggle('hidden', !show);
  if (show && currentVoter) {
    document.getElementById('dashboardEditName').value = currentVoter.name || '';
    document.getElementById('dashboardEditAadhaarName').value = currentVoter.aadhaarName || '';
    document.getElementById('dashboardEditEmail').value = currentVoter.email || '';
    document.getElementById('dashboardEditPhone').value = currentVoter.phone || '';
    document.getElementById('dashboardEditNationalId').value = currentVoter.nationalId || '';
  }
}

async function handleToggleProfileEdit() {
  const form = document.getElementById('dashboardEditForm');
  toggleProfileEditForm(form.classList.contains('hidden'));
}

async function handleSaveProfile() {
  const name = document.getElementById('dashboardEditName').value.trim();
  const aadhaarName = document.getElementById('dashboardEditAadhaarName').value.trim();
  const email = document.getElementById('dashboardEditEmail').value.trim();
  const phone = document.getElementById('dashboardEditPhone').value.trim();
  const nationalId = document.getElementById('dashboardEditNationalId').value.trim();
  if (!name || !aadhaarName || !email || !phone || !nationalId) {
    showStatus('All profile fields are required.', true);
    return;
  }
  const data = await request('voter/profile', 'POST', { name, aadhaarName, email, phone, nationalId });
  if (data.success) {
    showStatus(data.message || 'Profile updated successfully.');
    if (data.verification) {
      let note = '';
      if (data.verification.emailLink) note += ` Email link: ${data.verification.emailLink}`;
      if (data.verification.smsOtp) note += ` SMS OTP: ${data.verification.smsOtp}`;
      if (note) {
        showRegistrationNotification(`Verification reset.${note}`);
      }
    }
    toggleProfileEditForm(false);
    await updateCurrentUser();
  } else {
    showStatus(data.error || 'Failed to update profile.', true);
  }
}

async function handleAddCandidate() {
  const name = document.getElementById('candidateName').value.trim();
  const adminSecret = document.getElementById('adminSecret').value.trim();
  if (!name || !adminSecret) {
    showStatus('Candidate name and admin secret are required.', true);
    return;
  }
  const data = await request('candidate', 'POST', { name, adminSecret });
  if (data.success) {
    showStatus('Candidate added successfully.');
    document.getElementById('candidateName').value = '';
    await refreshCandidates();
  } else {
    showStatus(data.error || 'Failed to add candidate.', true);
  }
}

async function handleApproveVoter() {
  const voterName = document.getElementById('approveVoterName').value.trim();
  const adminSecret = document.getElementById('adminSecret').value.trim();
  if (!voterName || !adminSecret) {
    showStatus('Voter name and admin secret are required.', true);
    return;
  }
  const data = await request('voter/approve', 'POST', { voterName, adminSecret });
  if (data.success) {
    showStatus('Voter approved successfully.');
    document.getElementById('approveVoterName').value = '';
    await updateCurrentUser();
  } else {
    showStatus(data.error || 'Failed to approve voter.', true);
  }
}

async function handleVote() {
  const candidateId = parseInt(document.getElementById('candidateSelect').value, 10);
  if (!candidateId) {
    showStatus('Candidate selection is required.', true);
    return;
  }
  const data = await request('vote', 'POST', { candidateId });
  if (data.success) {
    showStatus('Vote cast successfully.');
    await refreshResults();
    await refreshChain();
    await updateCurrentUser();
  } else {
    showStatus(data.error || 'Failed to cast vote.', true);
  }
}

async function handleDashboardVote() {
  const candidateId = parseInt(document.getElementById('dashboardCandidateSelect').value, 10);
  if (!candidateId) {
    showStatus('Candidate selection is required.', true);
    return;
  }
  const data = await request('vote', 'POST', { candidateId });
  if (data.success) {
    showStatus('Vote cast successfully.');
    await refreshResults();
    await refreshChain();
    await updateCurrentUser();
  } else {
    showStatus(data.error || 'Failed to cast vote.', true);
  }
}

async function handleUpdatePhase() {
  const phase = document.getElementById('phaseSelect').value;
  const adminSecret = document.getElementById('adminSecret').value.trim();
  if (!phase || !adminSecret) {
    showStatus('Phase and admin secret are required.', true);
    return;
  }
  const data = await request('phase', 'POST', { phase, adminSecret });
  if (data.success) {
    showStatus(`Phase updated to ${data.phase}.`);
    await refreshPhase();
  } else {
    showStatus(data.error || 'Failed to update phase.', true);
  }
}

async function handleDeployContract() {
  const adminSecret = document.getElementById('adminSecret').value.trim();
  if (!adminSecret) {
    showStatus('Admin secret is required.', true);
    return;
  }
  const data = await request('contract/deploy', 'POST', { adminSecret });
  if (data.success) {
    showStatus('Voting contract deployed successfully.');
    await refreshContract();
  } else {
    showStatus(data.error || 'Failed to deploy contract.', true);
  }
}

function bindEvents() {
  document.getElementById('registerBtn').addEventListener('click', handleRegister);
  document.getElementById('loginBtn').addEventListener('click', handleLogin);
  document.getElementById('logoutBtn').addEventListener('click', handleLogout);
  document.getElementById('verifyEmailBtn').addEventListener('click', handleVerifyEmail);
  document.getElementById('verifyPhoneBtn').addEventListener('click', handleVerifyPhone);
  document.getElementById('resendVerificationBtn').addEventListener('click', handleResendVerification);
  const popupCloseBtn = document.getElementById('popupCloseBtn');
  if (popupCloseBtn) {
    popupCloseBtn.addEventListener('click', hidePopup);
  }
  document.getElementById('addCandidateBtn').addEventListener('click', handleAddCandidate);
  document.getElementById('approveVoterBtn').addEventListener('click', handleApproveVoter);
  document.getElementById('voteBtn').addEventListener('click', handleVote);
  document.getElementById('dashboardVoteBtn').addEventListener('click', handleDashboardVote);
  document.getElementById('dashboardRefreshBtn').addEventListener('click', async () => {
    await refreshCandidates();
    await refreshResults();
    await refreshChain();
    await updateCurrentUser();
    showStatus('Dashboard refreshed.');
  });
  document.getElementById('refreshHistory').addEventListener('click', refreshElectionHistory);
  document.getElementById('dashboardEditBtn').addEventListener('click', handleToggleProfileEdit);
  document.getElementById('dashboardSaveProfileBtn').addEventListener('click', handleSaveProfile);
  document.getElementById('refreshResults').addEventListener('click', refreshResults);
  document.getElementById('refreshChain').addEventListener('click', refreshChain);
  document.getElementById('updatePhaseBtn').addEventListener('click', handleUpdatePhase);
  document.getElementById('deployContractBtn').addEventListener('click', handleDeployContract);
  document.getElementById('loadAuditBtn').addEventListener('click', refreshAuditLog);
}

async function init() {
  bindEvents();
  applyQueryParams();
  hideUserDashboard();
  initRealtime();
  await refreshCandidates();
  await refreshResults();
  await refreshChain();
  await refreshPhase();
  await refreshContract();
  await refreshAuditLog();
  await refreshElectionHistory();
  await updateCurrentUser();
  showStatus('Ready');
  setInterval(async () => {
    await refreshResults();
    await refreshPhase();
    await refreshContract();
    await refreshAuditLog();
  }, AUTO_REFRESH_MS);
}

window.addEventListener('DOMContentLoaded', init);
