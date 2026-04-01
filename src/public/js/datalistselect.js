addEventListener('input', e => {
  const input = e.target
  if (!(input instanceof HTMLInputElement)) return
  if (!input.list) return
  const options = Array.from(input.list.options)
  const option = options.find(option => option.value === input.value)
  if (!option) return
  input.dispatchEvent(new CustomEvent('datalistselect', { detail: { option } }))
})
