if (new URLSearchParams(location.search).get('view') === 'classic') {
  await import('./main');
} else {
  await import('./pania/main');
}
export {};
