(function () {
  const SESSION_KEY_PREFIX = "irctc_agent_once::";

  function normalizeText(value) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function textMatches(value, pattern) {
    return pattern.test(normalizeText(value));
  }

  function visible(element) {
    if (!element) return false;
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
  }

  function setNativeValue(element, value) {
    if (!element) return false;
    const prototype = Object.getPrototypeOf(element);
    const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
    if (descriptor?.set) {
      descriptor.set.call(element, value);
    } else {
      element.value = value;
    }
    element.dispatchEvent(new Event("input", { bubbles: true }));
    try {
      element.dispatchEvent(new InputEvent("input", { bubbles: true, cancelable: true, inputType: "insertFromPaste", data: String(value) }));
    } catch {
      // InputEvent not supported in very old contexts
    }
    element.dispatchEvent(new Event("change", { bubbles: true }));
    element.dispatchEvent(new Event("blur", { bubbles: true }));
    return true;
  }

  /** Normalize popup/storage values to IRCTC DD/MM/YYYY. */
  function normalizeJourneyDateForIrctc(rawValue) {
    let s = String(rawValue || "")
      .trim()
      .replace(/[\uFF0F\u2044]/g, "/")
      .replace(/\s+/g, "");
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (iso) {
      const [, y, m, d] = iso;
      return `${d}/${m}/${y}`;
    }
    return s;
  }

  function dateDigitsOnly(s) {
    return String(s || "").replace(/\D/g, "");
  }

  function journeyDatesMatch(a, b) {
    const da = dateDigitsOnly(a);
    const db = dateDigitsOnly(b);
    if (da.length >= 8 && db.length >= 8) return da === db;
    return normalizeText(a) === normalizeText(b);
  }

  /** IRCTC uses Angular; date fields are often mat-datepicker inputs (sometimes readonly). */
  function setDateInputValue(element, rawValue) {
    if (!element || !rawValue) return false;
    const value = normalizeJourneyDateForIrctc(rawValue);
    const wasReadOnly = element.readOnly;
    if (wasReadOnly) {
      try {
        element.readOnly = false;
      } catch {
        // ignore
      }
    }
    try {
      element.focus();
    } catch {
      // ignore
    }

    // Prefer clear + insertText first (masked Angular/Material inputs behave better than bulk value).
    try {
      element.value = "";
      element.dispatchEvent(new Event("input", { bubbles: true }));
      if (document.execCommand && document.execCommand("insertText", false, value)) {
        element.dispatchEvent(new Event("change", { bubbles: true }));
      }
    } catch {
      // ignore
    }

    if (!journeyDatesMatch(element.value, value)) {
      setNativeValue(element, value);
    }
    try {
      element.setAttribute("value", value);
    } catch {
      // ignore
    }

    // Some masked inputs ignore programmatic sets; try a "typing" fallback.
    if (!journeyDatesMatch(element.value, value)) {
      try {
        element.value = "";
      } catch {
        // ignore
      }
      for (const ch of value) {
        try {
          element.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: ch }));
        } catch {
          // ignore
        }
        try {
          element.value = String(element.value || "") + ch;
        } catch {
          // ignore
        }
        try {
          element.dispatchEvent(new Event("input", { bubbles: true }));
        } catch {
          // ignore
        }
        try {
          element.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: ch }));
        } catch {
          // ignore
        }
        try {
          element.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, key: ch }));
        } catch {
          // ignore
        }
      }
      try {
        element.dispatchEvent(new Event("change", { bubbles: true }));
      } catch {
        // ignore
      }
    }
    try {
      element.dispatchEvent(new Event("keyup", { bubbles: true }));
    } catch {
      // ignore
    }
    if (wasReadOnly) {
      try {
        element.readOnly = true;
      } catch {
        // ignore
      }
    }
    return journeyDatesMatch(element.value, value);
  }

  function clickElement(element) {
    if (!element || !visible(element)) return false;
    element.scrollIntoView({ block: "center", inline: "center" });
    element.click();
    return true;
  }

  /** IRCTC Angular app may mount inputs inside shadow roots; query the full tree. */
  function querySelectorAllDeep(selector, root = document) {
    const out = [];
    const seen = new Set();
    function walk(node) {
      if (!node) return;
      try {
        node.querySelectorAll(selector).forEach((el) => {
          if (!seen.has(el)) {
            seen.add(el);
            out.push(el);
          }
        });
      } catch {
        // ignore
      }
      const descendants = node.querySelectorAll ? node.querySelectorAll("*") : [];
      descendants.forEach((el) => {
        if (el.shadowRoot) walk(el.shadowRoot);
      });
    }
    walk(root);
    return out;
  }

  function getAllTextInputs() {
    const merged = [...document.querySelectorAll("input, textarea"), ...querySelectorAllDeep("input, textarea")];
    const uniq = [];
    const seen = new Set();
    for (const el of merged) {
      if (seen.has(el)) continue;
      seen.add(el);
      uniq.push(el);
    }
    return uniq.filter(visible);
  }

  function inputDescriptor(input) {
    const labelText = input.closest("label")?.textContent || "";
    const parentText = input.parentElement?.textContent || "";
    return normalizeText(
      [
        input.placeholder,
        input.getAttribute("aria-label"),
        input.getAttribute("formcontrolname"),
        input.getAttribute("name"),
        input.id,
        labelText,
        parentText
      ]
        .filter(Boolean)
        .join(" ")
    );
  }

  function queryTextInput(patterns) {
    return getAllTextInputs().find((input) => {
      const nearbyText = inputDescriptor(input);
      return patterns.some((pattern) => pattern.test(nearbyText));
    });
  }

  function querySelect(patterns) {
    return Array.from(document.querySelectorAll("select")).find((select) => {
      const nearbyText = [
        select.getAttribute("aria-label"),
        select.getAttribute("name"),
        select.id,
        select.closest("label")?.textContent,
        select.parentElement?.textContent
      ]
        .filter(Boolean)
        .join(" ");

      return patterns.some((pattern) => textMatches(nearbyText, pattern));
    });
  }

  function setNativeSelect(select, value, aliases = []) {
    if (!select) return false;
    const normalizedTarget = normalizeText(value);
    const normalizedAliases = aliases.map(normalizeText);
    const option = Array.from(select.options).find((item) => {
      const text = normalizeText(item.textContent);
      const candidate = normalizeText(item.value);
      return (
        text === normalizedTarget ||
        candidate === normalizedTarget ||
        text.includes(normalizedTarget) ||
        normalizedAliases.some((alias) => text.includes(alias) || candidate === alias)
      );
    });
    if (!option) return false;
    select.value = option.value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  function clickButton(pattern, root = document) {
    const nodes = Array.from(root.querySelectorAll("button, a, span, div")).filter(visible);
    const button = nodes.find((node) => pattern.test(normalizeText(node.textContent)));
    return clickElement(button);
  }

  function firstVisible(selectors) {
    for (const selector of selectors) {
      const element = Array.from(document.querySelectorAll(selector)).find(visible);
      if (element) return element;
    }
    return null;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function runOnce(key) {
    try {
      const fullKey = `${SESSION_KEY_PREFIX}${key}`;
      if (sessionStorage.getItem(fullKey) === "1") return false;
      sessionStorage.setItem(fullKey, "1");
      return true;
    } catch {
      return true;
    }
  }

  function pickDateInput(allInputs) {
    const list = allInputs || getAllTextInputs();
    let best = null;
    let bestScore = 0;
    for (const input of list) {
      const t = (input.type || "").toLowerCase();
      if (t === "hidden" || t === "checkbox" || t === "radio" || t === "submit" || t === "button") continue;
      const desc = inputDescriptor(input);
      const ph = (input.placeholder || "").toLowerCase();
      const fc = (input.getAttribute("formcontrolname") || "").toLowerCase();
      const id = (input.id || "").toLowerCase();
      const cls = String(input.className || "").toLowerCase();

      let score = 0;
      if (/dd\s*\/\s*mm\s*\/\s*yyyy|dd\/mm\/yyyy/.test(ph)) score += 20;
      if (cls.includes("mat-datepicker-input") || cls.includes("datepicker")) score += 14;
      if (/\bjourneydate\b|\bjrnydate\b|\bjourney_date\b|\btraveldate\b|\bdateofjourney\b/.test(fc)) score += 14;
      if (/\bjourneydate\b|\bjrnydate\b|\bdateofjourney\b/.test(id)) score += 12;
      if (/\bjourney\s*date\b|\bdate\s*of\s*journey\b|\bdd\/mm\/yyyy\b/.test(desc)) score += 12;
      if (/\bcalendar\b/.test(desc) || /\bcalendar\b/.test(ph)) score += 6;
      if (/\bjourney\b/.test(desc) && /\bdate\b/.test(desc)) score += 8;
      if (/\bdate\b/.test(desc) && !/\bfrom\b|\bto\b|\bstation\b|\bname\b|\bsearch\b/.test(desc)) score += 4;
      if (/\bfrom\b|\bto\b/.test(desc) && !/\bjourney|dd\/mm|calendar|datepicker/.test(desc + ph + fc)) score -= 12;

      if (score > bestScore) {
        bestScore = score;
        best = input;
      }
    }
    if (best && bestScore >= 6) return best;

    const byPlaceholder = querySelectorAllDeep('input[placeholder*="DD/MM"], input[placeholder*="dd/mm"]').find(visible);
    if (byPlaceholder) return byPlaceholder;

    const matPicker = querySelectorAllDeep("input.mat-datepicker-input, input[matdatepicker], input[matDatepicker]").find(visible);
    if (matPicker) return matPicker;

    return queryTextInput([/\bjourney\s*date\b/, /\bdd\s*\/\s*mm\s*\/\s*yyyy\b/, /journeydate/, /jrnydate/, /\bdate\s*of\s*journey\b/]);
  }

  function looksLikeSearchPage() {
    const inputs = getAllTextInputs();
    const hasFrom = Boolean(queryTextInput([/\bfrom\b/, /source/, /boarding/]));
    const hasTo = Boolean(queryTextInput([/\bto\b/, /destination/]));
    const hasDate = Boolean(pickDateInput(inputs));
    const hasSearchButton = /search train|find trains/.test(normalizeText(document.body.textContent));
    return (hasFrom && hasTo && hasDate) || hasSearchButton;
  }

  function looksLikeResultsPage() {
    const text = normalizeText(document.body.textContent);
    return /book now/.test(text) && /\b\d{4,5}\b/.test(text);
  }

  function looksLikePassengerPage() {
    const text = normalizeText(document.body.textContent);
    return /passenger details|passengers/.test(text) && /age|gender|berth/.test(text);
  }

  async function fillLogin(profile, actions) {
    if (!profile.username && !profile.password) return;
    const usernameInput = queryTextInput([/user ?name/, /login/]);
    const passwordInput = queryTextInput([/password/]);

    if (usernameInput && profile.username) {
      setNativeValue(usernameInput, profile.username);
      actions.push("Filled user name");
    }
    if (passwordInput && profile.password) {
      setNativeValue(passwordInput, profile.password);
      actions.push("Filled password");
    }
  }

  async function fillSearchForm(profile, actions) {
    const inputs = getAllTextInputs();

    function pickStationInput(kind) {
      const candidates = inputs
        .map((input) => ({ input, desc: inputDescriptor(input) }))
        .filter(({ desc }) => /from|to|source|destination|boarding/.test(desc));

      const fromWord = /\bfrom\b/;
      const toWord = /\bto\b/;

      function score(desc) {
        let s = 0;
        if (kind === "from") {
          if (fromWord.test(desc)) s += 8;
          if (/source/.test(desc)) s += 6;
          if (/boarding/.test(desc)) s += 5;
          if (toWord.test(desc)) s -= 6;
          if (/destination/.test(desc)) s -= 4;
        } else {
          if (toWord.test(desc)) s += 8;
          if (/destination/.test(desc)) s += 6;
          if (fromWord.test(desc)) s -= 6;
          if (/source|boarding/.test(desc)) s -= 4;
        }
        return s;
      }

      let best = null;
      let bestScore = 0;
      for (const c of candidates) {
        const s = score(c.desc);
        if (s > bestScore) {
          bestScore = s;
          best = c.input;
        }
      }
      return best;
    }

    const sourceInput = pickStationInput("from") || queryTextInput([/\bfrom\b/, /source/, /boarding/]);
    const destinationInput = pickStationInput("to") || queryTextInput([/\bto\b/, /destination/]);
    const dateInput = pickDateInput(inputs);

    if (sourceInput && profile.source) {
      setNativeValue(sourceInput, profile.source);
      actions.push("Filled source");
    }
    if (destinationInput && profile.destination) {
      setNativeValue(destinationInput, profile.destination);
      actions.push("Filled destination");
    }
    let dateFilledOk = !profile.journeyDate;
    if (profile.journeyDate) {
      await sleep(200);
      let dateEl = dateInput || pickDateInput(getAllTextInputs());
      let filled = false;
      for (let attempt = 0; attempt < 5 && !filled; attempt += 1) {
        if (!dateEl) {
          dateEl = pickDateInput(getAllTextInputs());
        }
        if (dateEl) {
          filled = setDateInputValue(dateEl, profile.journeyDate);
          if (filled) {
            actions.push("Filled journey date");
            dateFilledOk = true;
            break;
          }
        }
        await sleep(450 * (attempt + 1));
      }
      if (!dateFilledOk) {
        actions.push("Journey date field not updated (IRCTC may still be loading the form)");
      }
    }

    const quotaSelect = querySelect([/quota/]);
    if (quotaSelect && profile.quota) {
      setNativeSelect(quotaSelect, profile.quota, ["general"]);
      actions.push("Selected quota");
    }

    if (profile.autoSearch && dateFilledOk) {
      const onceKey = `search::${location.pathname}::${normalizeText(profile.source)}::${normalizeText(profile.destination)}::${profile.journeyDate}`;
      if (runOnce(onceKey)) {
        const clicked = clickButton(/search train|modify search|find trains/);
        if (clicked) {
          actions.push("Clicked search trains");
        }
      }
    }
  }

  function getTrainCards() {
    return Array.from(document.querySelectorAll("app-train-list, .train_avl_enq_box, .form-group, .col_pad, .pnrbox, .tbis-div"))
      .filter((node) => visible(node) && /\d{4,5}/.test(node.textContent || ""));
  }

  async function selectTrainAndCoach(profile, actions) {
    if (!profile.trainNumber) return;

    const cards = getTrainCards();
    const card = cards.find((node) => normalizeText(node.textContent).includes(normalizeText(profile.trainNumber)));
    if (!card) return;

    actions.push(`Matched train ${profile.trainNumber}`);

    if (profile.coachPreference) {
      const coachPattern = new RegExp(`(^|\\b)${profile.coachPreference.toLowerCase()}(\\b|\\))`);
      const coachNodes = Array.from(card.querySelectorAll("button, span, a, strong, div")).filter(visible);
      const coachNode = coachNodes.find((node) => coachPattern.test(normalizeText(node.textContent)));
      const onceCoachKey = `coach::${location.pathname}::${profile.trainNumber}::${profile.coachPreference}`;
      if (coachNode && runOnce(onceCoachKey) && clickElement(coachNode)) {
        actions.push(`Selected coach ${profile.coachPreference}`);
        await sleep(400);
      }
    }

    const onceBookKey = `book::${location.pathname}::${profile.trainNumber}::${profile.coachPreference || ""}`;
    if (runOnce(onceBookKey)) {
      const bookClicked = clickButton(/book now|book/i, card);
      if (bookClicked) {
        actions.push("Clicked book button");
      }
    }
  }

  function passengerRows() {
    return Array.from(document.querySelectorAll("app-passenger, .passenger-info, .passenger-details, .row"))
      .filter((node) => visible(node) && /name|age|gender|berth/.test(normalizeText(node.textContent)));
  }

  async function ensurePassengerCount(targetCount) {
    let rows = passengerRows();
    let safety = 0;
    while (rows.length < targetCount && safety < 6) {
      const addClicked = clickButton(/add passenger|add infant with berth|add/i);
      if (!addClicked) break;
      await sleep(500);
      rows = passengerRows();
      safety += 1;
    }
    return rows;
  }

  function fillPassengerRow(row, passenger, actions, index) {
    const inputs = Array.from(row.querySelectorAll("input, select")).filter(visible);
    const nameInput = inputs.find((input) => textMatches(
      [input.placeholder, input.name, input.getAttribute("formcontrolname"), input.parentElement?.textContent].join(" "),
      /name/
    )) || inputs.find((input) => input.type === "text");
    const ageInput = inputs.find((input) => textMatches(
      [input.placeholder, input.name, input.getAttribute("formcontrolname"), input.parentElement?.textContent].join(" "),
      /age/
    )) || inputs.find((input) => input.type === "number");
    const sexSelect = inputs.find((input) => input.tagName === "SELECT" && textMatches(
      [input.name, input.parentElement?.textContent].join(" "),
      /gender|sex/
    ));
    const berthSelect = inputs.find((input) => input.tagName === "SELECT" && textMatches(
      [input.name, input.parentElement?.textContent].join(" "),
      /berth|preference/
    ));

    if (nameInput && passenger.name) {
      setNativeValue(nameInput, passenger.name);
    }
    if (ageInput && passenger.age) {
      setNativeValue(ageInput, passenger.age);
    }
    if (sexSelect && passenger.sex) {
      setNativeSelect(sexSelect, passenger.sex, [
        passenger.sex === "M" ? "male" : "",
        passenger.sex === "F" ? "female" : "",
        passenger.sex === "T" ? "transgender" : ""
      ].filter(Boolean));
    }
    if (berthSelect && passenger.birthPreference) {
      const birthAliases = {
        LB: ["lower berth"],
        MB: ["middle berth"],
        UB: ["upper berth"],
        SL: ["side lower"],
        SU: ["side upper"],
        WS: ["window seat"]
      };
      setNativeSelect(berthSelect, passenger.birthPreference, birthAliases[passenger.birthPreference] || []);
    }

    actions.push(`Filled passenger ${index + 1}`);
  }

  async function fillPassengers(profile, actions) {
    if (!profile.autoFillPassengers || !profile.passengers?.length) return;
    let rows = passengerRows();
    if (!rows.length) return;

    rows = await ensurePassengerCount(profile.passengers.length);
    profile.passengers.forEach((passenger, index) => {
      if (rows[index]) {
        fillPassengerRow(rows[index], passenger, actions, index);
      }
    });
  }

  async function applyProfile(profile) {
    const actions = [];

    await fillLogin(profile, actions);

    if (looksLikeSearchPage()) {
      await fillSearchForm(profile, actions);
    }

    if (profile.autoSelectTrain) {
      if (looksLikeResultsPage()) {
        await selectTrainAndCoach(profile, actions);
      }
    }

    if (looksLikePassengerPage()) {
      await fillPassengers(profile, actions);
    }

    if (!actions.length) {
      return {
        ok: false,
        error: "No matching IRCTC fields were detected on this page."
      };
    }

    return {
      ok: true,
      message: actions.join(" | ")
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "APPLY_BOOKING_PROFILE") {
      sendResponse({ ok: false, error: "Unsupported message." });
      return false;
    }

    applyProfile(message.payload || {})
      .then(sendResponse)
      .catch((error) => {
        sendResponse({ ok: false, error: error.message || String(error) });
      });

    return true;
  });

  async function autoApplySavedProfile() {
    const { bookingProfile, agentEnabled } = await chrome.storage.local.get(["bookingProfile", "agentEnabled"]);
    if (!bookingProfile || !agentEnabled) return;

    const loginModal = firstVisible(["app-login", ".loginError", ".ng-trigger-overlayAnimation", ".modal-content"]);
    const shouldRun =
      Boolean(loginModal) ||
      looksLikeSearchPage() ||
      looksLikeResultsPage() ||
      looksLikePassengerPage();

    if (!shouldRun) return;

    await applyProfile(bookingProfile);
  }

  function scheduleAutoRun() {
    const delays = [400, 900, 1600, 2600, 4000, 6500];
    for (const ms of delays) {
      setTimeout(() => {
        autoApplySavedProfile().catch(() => {});
      }, ms);
    }
  }

  window.addEventListener("load", scheduleAutoRun);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) scheduleAutoRun();
  });
})();
