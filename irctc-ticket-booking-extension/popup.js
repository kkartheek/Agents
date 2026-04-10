const DEFAULT_PROFILE = {
  source: "",
  destination: "",
  journeyDate: "",
  trainNumber: "",
  coachPreference: "",
  quota: "GENERAL",
  username: "",
  password: "",
  autoSearch: true,
  autoSelectTrain: true,
  autoFillPassengers: true,
  passengers: [
    { name: "", age: "", sex: "", birthPreference: "" }
  ]
};

const inputIds = [
  "source",
  "destination",
  "journeyDate",
  "trainNumber",
  "coachPreference",
  "quota",
  "username",
  "password",
  "autoSearch",
  "autoSelectTrain",
  "autoFillPassengers"
];

const statusEl = document.getElementById("status");
const passengerListEl = document.getElementById("passengerList");
const passengerTemplate = document.getElementById("passengerTemplate");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.className = `status${isError ? " error" : ""}`;
}

function getFieldValue(id) {
  const el = document.getElementById(id);
  return el.type === "checkbox" ? el.checked : el.value.trim();
}

function setFieldValue(id, value) {
  const el = document.getElementById(id);
  if (el.type === "checkbox") {
    el.checked = Boolean(value);
    return;
  }
  el.value = value ?? "";
}

/** Convert yyyy-mm-dd (legacy storage) to DD/MM/YYYY for display. */
function journeyDateToDisplay(value) {
  const s = String(value || "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (iso) {
    const [, y, m, d] = iso;
    return `${d}/${m}/${y}`;
  }
  return s;
}

function normalizePassenger(passenger = {}) {
  return {
    name: String(passenger.name || ""),
    age: String(passenger.age || ""),
    sex: String(passenger.sex || ""),
    birthPreference: String(passenger.birthPreference || "")
  };
}

function buildProfileFromForm() {
  const profile = clone(DEFAULT_PROFILE);
  for (const id of inputIds) {
    profile[id] = getFieldValue(id);
  }
  profile.passengers = Array.from(passengerListEl.querySelectorAll(".passenger")).map((card) => ({
    name: card.querySelector('[data-field="name"]').value.trim(),
    age: card.querySelector('[data-field="age"]').value.trim(),
    sex: card.querySelector('[data-field="sex"]').value,
    birthPreference: card.querySelector('[data-field="birthPreference"]').value
  }));
  if (!profile.passengers.length) {
    profile.passengers = clone(DEFAULT_PROFILE.passengers);
  }
  return profile;
}

function attachPassengerEvents(card) {
  const removeButton = card.querySelector(".remove-passenger");
  removeButton.addEventListener("click", () => {
    if (passengerListEl.children.length === 1) {
      setStatus("At least one passenger row is required.", true);
      return;
    }
    card.remove();
    updatePassengerTitles();
    saveDraft();
  });

  for (const field of card.querySelectorAll("input, select")) {
    field.addEventListener("input", saveDraft);
    field.addEventListener("change", saveDraft);
  }
}

function updatePassengerTitles() {
  Array.from(passengerListEl.children).forEach((card, index) => {
    card.querySelector(".passenger-title").textContent = `Passenger ${index + 1}`;
  });
}

function addPassengerCard(passenger = {}, shouldSave = true) {
  const fragment = passengerTemplate.content.cloneNode(true);
  const card = fragment.querySelector(".passenger");
  const data = normalizePassenger(passenger);
  for (const [key, value] of Object.entries(data)) {
    card.querySelector(`[data-field="${key}"]`).value = value;
  }
  attachPassengerEvents(card);
  passengerListEl.appendChild(card);
  updatePassengerTitles();
  if (shouldSave) {
    saveDraft();
  }
}

function renderPassengers(passengers = []) {
  passengerListEl.innerHTML = "";
  const list = passengers.length ? passengers : clone(DEFAULT_PROFILE.passengers);
  list.forEach((passenger) => addPassengerCard(passenger, false));
  updatePassengerTitles();
}

async function saveDraft() {
  const profile = buildProfileFromForm();
  await chrome.storage.local.set({ bookingProfile: profile });
  setStatus("Draft saved locally.");
}

async function loadDraft() {
  const { bookingProfile } = await chrome.storage.local.get("bookingProfile");
  const profile = { ...clone(DEFAULT_PROFILE), ...(bookingProfile || {}) };
  for (const id of inputIds) {
    if (id === "journeyDate") {
      setFieldValue(id, journeyDateToDisplay(profile[id]));
    } else {
      setFieldValue(id, profile[id]);
    }
  }
  renderPassengers((profile.passengers || []).map(normalizePassenger));
}

async function sendMessage(type, payload = {}) {
  return chrome.runtime.sendMessage({ type, payload });
}

async function fillCurrentPage() {
  const profile = buildProfileFromForm();
  await chrome.storage.local.set({ bookingProfile: profile });
  setStatus("Applying profile on the current IRCTC page...");

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    throw new Error("No active tab found.");
  }
  if (!/^https:\/\/(www\.)?irctc\.co\.in\//i.test(tab.url || "")) {
    throw new Error("Open an IRCTC page first, then run Fill Current Page.");
  }

  const response = await chrome.tabs.sendMessage(tab.id, { type: "APPLY_BOOKING_PROFILE", payload: profile });
  if (!response?.ok) {
    throw new Error(response?.error || "Could not apply the profile on this page.");
  }
  setStatus(response.message || "Profile applied.");
}

async function openIrctc() {
  const profile = buildProfileFromForm();
  await chrome.storage.local.set({ bookingProfile: profile });
  await sendMessage("OPEN_IRCTC_HOME");
  setStatus("IRCTC opened in a new tab.");
}

async function startAgent() {
  const profile = buildProfileFromForm();
  await chrome.storage.local.set({ bookingProfile: profile, agentEnabled: true });
  await sendMessage("START_AGENT");
  setStatus("Agent started. It will navigate and fill on IRCTC pages.");
}

async function stopAgent() {
  await chrome.storage.local.set({ agentEnabled: false });
  await sendMessage("STOP_AGENT");
  setStatus("Agent stopped.");
}

async function clearForm() {
  for (const id of inputIds) {
    setFieldValue(id, DEFAULT_PROFILE[id]);
  }
  renderPassengers(clone(DEFAULT_PROFILE.passengers));
  await chrome.storage.local.set({ bookingProfile: clone(DEFAULT_PROFILE), agentEnabled: false });
  setStatus("Form cleared.");
}

document.getElementById("addPassenger").addEventListener("click", () => {
  addPassengerCard();
  setStatus("Passenger row added.");
});

document.getElementById("saveProfile").addEventListener("click", async () => {
  try {
    await saveDraft();
  } catch (error) {
    setStatus(error.message || String(error), true);
  }
});

document.getElementById("fillCurrentPage").addEventListener("click", async () => {
  try {
    await fillCurrentPage();
  } catch (error) {
    setStatus(error.message || String(error), true);
  }
});

document.getElementById("openIrctc").addEventListener("click", async () => {
  try {
    await openIrctc();
  } catch (error) {
    setStatus(error.message || String(error), true);
  }
});

document.getElementById("startAgent").addEventListener("click", async () => {
  try {
    await startAgent();
  } catch (error) {
    setStatus(error.message || String(error), true);
  }
});

document.getElementById("stopAgent").addEventListener("click", async () => {
  try {
    await stopAgent();
  } catch (error) {
    setStatus(error.message || String(error), true);
  }
});

document.getElementById("clearForm").addEventListener("click", async () => {
  try {
    await clearForm();
  } catch (error) {
    setStatus(error.message || String(error), true);
  }
});

for (const id of inputIds) {
  const el = document.getElementById(id);
  el.addEventListener("input", saveDraft);
  el.addEventListener("change", saveDraft);
}

loadDraft().catch((error) => {
  setStatus(error.message || String(error), true);
});
