// Historique d'annulation du texte.
//
// La zone de saisie sait annuler la frappe, mais pas les corrections appliquées par
// Virgule (le texte y est remplacé d'un bloc). Virgule tient donc son propre
// historique, qui couvre les deux : un état est mémorisé avant chaque correction et
// après chaque pause de frappe.

export interface EtatTexte {
  texte: string;
  curseur: number;
}

export class Historique {
  private passe: EtatTexte[] = [];
  private futur: EtatTexte[] = [];
  private readonly taille: number;

  constructor(taille = 200) {
    this.taille = taille;
  }

  /** Mémorise l'état d'avant une modification. Une nouvelle modification efface le « rétablir ». */
  memoriser(etat: EtatTexte): void {
    if (this.passe.at(-1)?.texte === etat.texte) return;
    this.passe.push(etat);
    if (this.passe.length > this.taille) this.passe.shift();
    this.futur = [];
  }

  /** Rend l'état précédent, en gardant l'état actuel pour « rétablir ». */
  annuler(actuel: EtatTexte): EtatTexte | null {
    let precedent = this.passe.pop();
    // Un état identique au texte actuel n'annulerait rien : on remonte plus loin.
    while (precedent && precedent.texte === actuel.texte) precedent = this.passe.pop();
    if (!precedent) return null;
    this.futur.push(actuel);
    return precedent;
  }

  retablir(actuel: EtatTexte): EtatTexte | null {
    const suivant = this.futur.pop();
    if (!suivant) return null;
    this.passe.push(actuel);
    return suivant;
  }

  get peutAnnuler(): boolean {
    return this.passe.length > 0;
  }

  get peutRetablir(): boolean {
    return this.futur.length > 0;
  }

  vider(): void {
    this.passe = [];
    this.futur = [];
  }
}
