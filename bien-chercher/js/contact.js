// L'adresse n'est assemblée qu'au clic, pour gêner les robots qui la collectent.
document.querySelectorAll("button.courriel").forEach((bouton) => {
  bouton.addEventListener("click", () => {
    const adresse = ["bienchercher2", ["gmail", "com"].join(".")].join("@");
    const lien = document.createElement("a");
    lien.href = "mailto:" + adresse;
    lien.textContent = adresse;
    bouton.replaceWith(lien);
    lien.focus();
  });
});
