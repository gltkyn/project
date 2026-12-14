const input = document.getElementById("diary");
let sending = false;

input.addEventListener("keydown", async (event) => {
  if (event.key !== "Enter" || sending) return;
  const text = input.value.trim();
  if (!text) return;

  sending = true;
  try {
    const res = await fetch("/add", {
      method: "POST",
      body: text,
      headers: { "X-Requested-With": "fetch" },
    });
    if (res.ok) input.value = "";
  } catch (_) {
    // server down — keep text in the box so it can be retried
  } finally {
    sending = false;
  }
});
