const relativize = (href: string | URL) => {
  const url = new URL(href, 'http://placeholder.invalid')
  return url.pathname + url.search + url.hash
}
