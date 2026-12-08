/** Traduz falhas comuns de autenticação do Git para uma instrução acionável. */
export function traduzirErroGit(msg) {
  return /could not read Username|Authentication failed|terminal prompts disabled|could not read Password|Permission denied \(publickey\)/i.test(String(msg))
    ? 'credencial do git ausente: rode "gh auth setup-git" (e confira "gh auth status") e entregue de novo'
    : null;
}
