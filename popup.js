const DEFAULT = { enabled: true, rules: [ { domain: "wikipedia.org", weight: 10 } ] };

function load() {
  chrome.storage.sync.get(DEFAULT, (st) => {
    document.getElementById("enabled").checked = !!st.enabled;
    renderRules(st.rules || []);
  });
}

function renderRules(rules) {
  const tbody = document.querySelector("#rules tbody");
  tbody.innerHTML = "";
  for (let i = 0; i < rules.length; i++) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${rules[i].domain}</td>
      <td class="right">${rules[i].weight}</td>
      <td class="right"><button data-i="${i}" class="del">✕</button></td>
    `;
    tbody.appendChild(tr);
  }
  tbody.querySelectorAll(".del").forEach(btn => {
    btn.addEventListener("click", () => {
      chrome.storage.sync.get(DEFAULT, (st) => {
        st.rules.splice(Number(btn.dataset.i), 1);
        chrome.storage.sync.set({ rules: st.rules }, load);
      });
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  load();

  document.getElementById("enabled").addEventListener("change", (e) => {
    chrome.storage.sync.set({ enabled: e.target.checked });
  });

  document.getElementById("add").addEventListener("click", () => {
    const domain = document.getElementById("domain").value.trim().toLowerCase().replace(/^https?:\/\//,"").replace(/\/.*$/,"");
    const weight = parseInt(document.getElementById("weight").value, 10) || 10;
    if (!domain) return;

    chrome.storage.sync.get(DEFAULT, (st) => {
      const exists = (st.rules || []).some(r => r.domain === domain);
      if (exists) { alert("Domain already exists"); return; }
      const next = (st.rules || []).concat({ domain, weight });
      chrome.storage.sync.set({ rules: next }, () => {
        document.getElementById("domain").value = "";
        document.getElementById("weight").value = "";
        load();
      });
    });
  });
});
