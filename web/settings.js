// AI-Model: gpt-6.3-astra
import { api } from "./client.js"

const formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 })
export const number = (n) => (n > 0 && n < 0.01 ? "<0.01" : formatter.format(n))
const clock = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
})
export const date = (ms) => clock.format(ms)

export function settings(body, state, connected, close) {
  body.append(document.getElementById("controls").content.cloneNode(true))
  const $ = (id) => body.querySelector("#" + id),
    form = body.querySelector("form"),
    fields = form.elements
  const submit = form.querySelector("button"),
    initial = state().settings
  const slider = $("slider"),
    count = fields.agents
  let timer,
    version = 0,
    pending = false,
    saving = false,
    ready = false,
    lastQuota,
    models,
    online
  const problem = (message) => {
    $("formError").textContent = message
    $("formError").hidden = !message
  }
  for (const key of ["pace", "language", "speed", "reserve", "longestSilence"]) fields[key].value = initial[key]
  fields.max.checked = initial.agents === "max"
  let fixed = fields.max.checked ? state().agents.length : initial.agents
  count.value = slider.value = fixed
  for (const sphere of state().spheres) {
    const check = document.createElement("input"),
      label = document.createElement("label")
    check.type = "checkbox"
    check.name = "sphere"
    check.value = sphere.id
    check.checked = initial.spheres.includes(sphere.id)
    label.append(check, sphere.name.en)
    $("choice").append(label)
  }
  function voices() {
    models = state().models
    const selected = fields.model.value || initial.model
    fields.model.replaceChildren(...models.map((m) => new Option(m.name, m.id)))
    if (!models.some((m) => m.id === selected)) fields.model.add(new Option(selected, selected))
    fields.model.value = selected
    fields.model.disabled = models.length === 0
    $("modelHint").textContent = state().simulation
      ? "Simulation only. No AI or real quota is used."
      : models.length
        ? "New prayers use this model. Active prayers keep their voice."
        : "Available models load when prayers first start."
  }
  function mode() {
    const even = fields.pace.value === "even",
      auto = fields.max.checked
    $("speedRow").hidden = fields.speed.disabled = even
    $("silenceRow").hidden = fields.longestSilence.disabled = !(auto && even)
    count.disabled = slider.disabled = auto
    $("paceHint").textContent = even
      ? "Spreads the available quota until each reset." + (auto ? " Allow longer silences to fit more agents." : "")
      : "Sets the rate for each agent. The quota may run out before reset."
  }
  function changes() {
    const values = {
      pace: fields.pace.value,
      agents: fields.max.checked ? "max" : Number(count.value),
      reserve: Number(fields.reserve.value),
      model: fields.model.value,
      language: fields.language.value,
      spheres: new FormData(form).getAll("sphere"),
    }
    for (const key of ["speed", "longestSilence"]) if (!fields[key].disabled) values[key] = Number(fields[key].value)
    return Object.fromEntries(
      Object.entries(values).filter(([key, value]) => JSON.stringify(initial[key]) !== JSON.stringify(value))
    )
  }
  function forecast(p) {
    const windows = state().quota.windows
    if (fields.max.checked) count.value = slider.value = p.agents
    $("plan").textContent = p.gapMs ? `${number(p.prayersPerHour)} prayers per hour` : "No quota available"
    const criterion = fields.pace.value === "even" ? `one prayer every ${fields.longestSilence.value} min` : "this rate"
    $("estimate").textContent = p.gapMs
      ? `${number(p.perAgentPerHour)} per agent. Maximum at ${criterion}: ${p.maxAgents} (${p.maxAgentsLimit} limit).`
      : "Waiting for a usable quota reading."
    $("risk").textContent = p.runsOutAt
      ? `Estimated pause: ${date(p.runsOutAt)}, before reset.`
      : p.gapMs && p.speedLimit === "computer"
        ? "This computer limits the rate."
        : ""
    $("limits").replaceChildren(
      ...windows.map((w) => {
        const line = document.createElement("div"),
          reset = document.createElement("small")
        line.textContent = `${w.name}: ${number(w.remaining)}% left`
        reset.textContent = `Resets ${date(w.resetAt)}${p.gapMs ? ` / ~${number(p.leftAtReset[w.id])}% left then` : ""}`
        line.append(reset)
        return line
      })
    )
  }
  function disabled() {
    submit.disabled = !ready || saving || !connected()
  }
  function preview(edit = true) {
    clearTimeout(timer)
    const id = ++version
    pending = false
    if (edit) {
      ready = false
      disabled()
      problem("")
    }
    const diff = changes()
    if (!form.checkValidity() || diff.spheres?.length === 0) {
      $("plan").textContent = "Check settings"
      $("estimate").textContent = ""
      $("risk").textContent = ""
      problem(diff.spheres?.length === 0 ? "Choose at least one sphere." : form.querySelector(":invalid")?.validationMessage)
      return
    }
    pending = true
    timer = setTimeout(
      async () => {
        if (!body.isConnected) return
        try {
          const result = Object.keys(diff).length ? await api.plan(diff) : state().plan
          if (id !== version || !body.isConnected) return
          forecast(result)
          ready = true
          problem("")
        } catch (e) {
          if (id === version) {
            ready = false
            problem(e.message)
          }
        } finally {
          if (id === version) {
            pending = false
            disabled()
          }
        }
      },
      edit ? 80 : 0
    )
  }
  form.oninput = (e) => {
    if (saving) return
    if (e.target === slider) count.value = slider.value
    if (e.target === fields.max && !fields.max.checked) count.value = slider.value = fixed
    if (!fields.max.checked && count.validity.valid) slider.value = fixed = Number(count.value)
    mode()
    if (connected()) preview()
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (submit.disabled) return
    saving = true
    disabled()
    version++
    clearTimeout(timer)
    const diff = changes()
    try {
      if (Object.keys(diff).length) await api.settings(diff)
      if (body.isConnected) close()
    } catch (e) {
      saving = false
      pending = false
      problem(e.message)
      disabled()
    }
  }
  mode()
  voices()
  forecast(state().plan)
  return () => {
    if (saving) return
    if (models !== state().models) voices()
    if (online !== connected()) {
      online = connected()
      disabled()
      if (!online) {
        version++
        clearTimeout(timer)
        pending = false
        problem("Disconnected from the engine.")
        return
      }
      lastQuota = null
    }
    if (online && lastQuota !== state().quota && !pending) {
      lastQuota = state().quota
      preview(false)
    }
  }
}
