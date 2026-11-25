// Demo only: ?profile=hr&density=compact&platform=line sets the data attributes, so one example can be viewed in every profile.
const q = new URLSearchParams(location.search), root = document.documentElement;
for (const k of ['profile', 'density', 'platform']) if (q.get(k)) root.setAttribute('data-jw-' + k, q.get(k));
