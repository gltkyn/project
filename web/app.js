"use strict";
const byId = id => document.getElementById(id);
const input = byId("diary");
const alerts = byId("alerts");
const node = (tag, text, className) => {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
};
const time = iso => iso.slice(11, 16);
const day = iso => iso.slice(0, 10);
const dateLabel = iso => new Date(day(iso) + "T12:00").toLocaleDateString("en-GB", {
  weekday: "short", day: "numeric", month: "short",
});
let sending = false;
let revision = 0;
let rendered = "";

async function send(event, text) {
  if (sending || !text.trim()) return;
  sending = true;
  byId("save").disabled = true;
  byId("status").textContent = "";
  try {
    const res = await fetch(event === "diary:add" ? "/add" : "/event/" + event, {
      method: "POST", body: text, headers: { "X-Requested-With": "fetch" },
    });
    const reply = (await res.text()).trim();
    if (!res.ok) throw new Error(reply || "Save failed.");
    if (event === "diary:add" && input.value === text) input.value = "";
    byId("status").textContent = reply === "ok" ? "Saved" : reply;
    rendered = "";
    await refresh();
  } catch (error) {
    byId("status").textContent = "Could not confirm save. " + error.message;
  } finally {
    sending = false;
    byId("save").disabled = false;
  }
}

byId("entry").onsubmit = event => {
  event.preventDefault();
  send("diary:add", input.value);
};
input.onkeydown = event => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    byId("entry").requestSubmit();
  }
};

function action(label, event, id) {
  const button = node("button", label);
  button.type = "button";
  button.onclick = () => send("todo:" + event, id);
  return button;
}

function taskCard(task, block) {
  const card = node("article", null, "task");
  card.id = task.id;
  card.append(node("div", task.todo));
  const minutes = task.plan?.minutes;
  const info = minutes ? minutes + " min" : "Duration needed";
  card.append(node("small", task.id + " · " + info + (block ? "" : " · No free slot")));
  const controls = node("div", null, "controls");
  const form = node("form");
  const duration = node("input");
  duration.type = "number";
  duration.min = 1;
  duration.max = 1440;
  duration.required = true;
  duration.placeholder = "Minutes";
  duration.value = minutes || "";
  duration.setAttribute("aria-label", "Minutes for " + task.todo);
  form.append(duration, node("button", "Set"));
  form.onsubmit = e => {
    e.preventDefault();
    send("todo:minutes", task.id + " " + duration.value);
  };
  controls.append(action("Done", "done", task.id), form, action("Remove", "remove", task.id));
  card.append(controls);
  return card;
}

function alertPreference() {
  if (!("Notification" in window)) return;
  try { localStorage.getItem("desktop"); } catch (_) { return; }
  alerts.hidden = Notification.permission === "denied";
  alerts.textContent = localStorage.getItem("desktop") === "on"
    ? "Disable desktop reminders" : "Enable desktop reminders";
}
alerts.onclick = async () => {
  if (localStorage.getItem("desktop") === "on") localStorage.removeItem("desktop");
  else if (await Notification.requestPermission() === "granted") localStorage.setItem("desktop", "on");
  alertPreference();
  refresh();
};
alertPreference();

function notify(block) {
  if (alerts.hidden || Notification.permission !== "granted" ||
      localStorage.getItem("desktop") !== "on") return;
  const tag = "reminder-" + block.id;
  if (localStorage.getItem(tag) === block.start) return;
  try {
    new Notification("Librarian · " + time(block.start), { body: block.title, tag });
    localStorage.setItem(tag, block.start);
  } catch (_) { /* The in-page reminder remains available. */ }
}

function display({ now, todos, blocks }) {
  byId("clock").textContent = dateLabel(now) + " · " + time(now);
  const due = blocks.filter(b => b.todo_id && Date.parse(b.start) <= Date.parse(now));
  due.forEach(notify);
  const key = JSON.stringify([day(now), todos, blocks, due]);
  if (rendered === key || (rendered && document.activeElement.matches("#todos input"))) return;
  rendered = key;
  byId("due").hidden = !due.length;
  byId("due").replaceChildren(...due.map(b => {
    const notice = node("div", null, "notice");
    notice.append(node("strong", "Due · " + b.title), action("Done", "done", b.todo_id),
      action("Tomorrow", "later", b.todo_id));
    return notice;
  }));

  byId("count").textContent = todos.length;
  const linked = new Map(blocks.map(b => [b.todo_id, b]));
  byId("todos").replaceChildren(...todos.map(t => taskCard(t, linked.get(t.id))));
  if (!todos.length) byId("todos").append(node("p", "No open tasks.", "empty"));
  const timeline = byId("timeline");
  timeline.replaceChildren();
  let lastDay;
  for (const b of blocks) {
    if (lastDay !== day(b.start)) {
      lastDay = day(b.start);
      timeline.append(node("h3", (lastDay === day(now) ? "Today · " : "") + dateLabel(b.start)));
    }
    const row = node("div", null, "slot");
    const nextDay = day(b.start) !== day(b.end);
    const range = b.reminder ? time(b.start) : time(b.start) + "–" + time(b.end) + (nextDay ? " +1d" : "");
    const title = node(b.todo_id ? "a" : "div", b.title, "label");
    if (b.todo_id) title.href = "#" + b.todo_id;
    const kind = !b.todo_id ? "Fixed" : (b.reminder ? "Reminder" : "Suggested") + " · " + b.todo_id;
    title.append(node("span", kind, "kind"));
    row.append(node("span", range, "time"), title);
    timeline.append(row);
  }
  if (!blocks.length) timeline.append(node("p", "No time reserved.", "empty"));
}

async function refresh() {
  const ticket = ++revision;
  try {
    const res = await fetch("/timeline", { cache: "no-store" });
    if (!res.ok) throw new Error(await res.text());
    const view = await res.json();
    if (ticket !== revision) return;
    byId("error").textContent = "";
    display(view);
  } catch (error) {
    if (ticket === revision) byId("error").textContent = "Timeline unavailable. " + error.message;
  }
}
refresh();
setInterval(refresh, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
