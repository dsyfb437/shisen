// Optional prelude. Read a small, known set of preferences in this origin
// only. Keep the original keys for rollback and leave newer choices intact.
;(() => {
  const book = document.querySelector("#top.book")
  const previous = book?.dataset.previousStorage
  if (!previous) return
  const storage = "shisen:" + book.dataset.scope + ":"
  const choices = Array.from(book.querySelectorAll(".appearance input"))
  for (const key of ["history", "toc", "rail", "tone", "width", "size"]) {
    try {
      if (localStorage.getItem(storage + key) !== null) continue
      let value = JSON.parse(localStorage.getItem(previous + key))
      if (key === "history") {
        if (!Array.isArray(value)) continue
        value = value.filter((item) => typeof item === "string").slice(0, 50)
      } else if (key === "rail" || key === "toc") {
        if (typeof value !== "boolean") continue
      } else if (!choices.some((radio) => radio.name === key && radio.value === value)) {
        continue
      }
      localStorage.setItem(storage + key, JSON.stringify(value))
    } catch {
      // Storage can be disabled, or just one preference could be malformed.
    }
  }
})()
