const QUOTES = [
  { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
  { text: "Focus on being productive instead of busy.", author: "Tim Ferriss" },
  { text: "You don't have to be great to start, but you have to start to be great.", author: "Zig Ziglar" },
  { text: "The successful warrior is the average person, with laser-like focus.", author: "Bruce Lee" },
  { text: "It always seems impossible until it's done.", author: "Nelson Mandela" },
  { text: "Do something today that your future self will thank you for.", author: "Sean Patrick Flanery" },
  { text: "Discipline is choosing between what you want now and what you want most.", author: "Abraham Lincoln" },
  { text: "The way to get started is to quit talking and begin doing.", author: "Walt Disney" },
  { text: "Success is the sum of small efforts, repeated day in and day out.", author: "Robert Collier" },
  { text: "Push yourself, because no one else is going to do it for you.", author: "Anonymous" },
];

// Random quote
const q = QUOTES[Math.floor(Math.random() * QUOTES.length)];
document.getElementById("quote-text").textContent = "\u201C" + q.text + "\u201D";
document.getElementById("quote-author").textContent = "\u2014 " + q.author;

// Hostname
let hostname = "";
try {
  if (document.referrer) hostname = new URL(document.referrer).hostname;
} catch (_) {}
if (!hostname) {
  const params = new URLSearchParams(location.search);
  hostname = params.get("site") || "This website";
}
document.getElementById("hostname-display").textContent = hostname + " is blocked";

// Countdown
chrome.storage.sync.get("siteblocker_rules", function (data) {
  const rules = data.siteblocker_rules || [];
  const h = hostname.replace(/^www\./, "");
  const rule = rules.find(function (r) { return r.hostname === h; });
  const el = document.getElementById("countdown-display");
  if (rule) {
    if (rule.blockUntil === null) {
      el.textContent = "Blocked permanently";
    } else {
      function tick() {
        const diff = rule.blockUntil - Date.now();
        if (diff <= 0) {
          el.textContent = "Block ended \u2014 you can navigate away";
          return;
        }
        const hrs = Math.floor(diff / 3600000);
        const mins = Math.floor((diff % 3600000) / 60000);
        const secs = Math.floor((diff % 60000) / 1000);
        el.textContent = "Unblocks in " + (hrs ? hrs + "h " : "") + mins + "m " + secs + "s";
        setTimeout(tick, 1000);
      }
      tick();
    }
  } else {
    el.style.display = "none";
  }
});

// Slideshow
const slides = document.querySelectorAll(".slide");
const dotsContainer = document.getElementById("dots");
let current = 0;

slides.forEach(function (_, i) {
  const dot = document.createElement("div");
  dot.className = "dot" + (i === 0 ? " active" : "");
  dot.addEventListener("click", function () { goTo(i); });
  dotsContainer.appendChild(dot);
});

slides[0].classList.add("active");

function goTo(index) {
  slides[current].classList.remove("active");
  dotsContainer.children[current].classList.remove("active");
  current = index;
  slides[current].classList.add("active");
  dotsContainer.children[current].classList.add("active");
}

setInterval(function () {
  goTo((current + 1) % slides.length);
}, 6000);

// Button handlers (replacing inline onclick)
document.getElementById("btn-back").addEventListener("click", function () {
  history.back();
});
document.getElementById("btn-close").addEventListener("click", function () {
  window.close();
});
