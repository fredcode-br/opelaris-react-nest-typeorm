import { expect, test } from '@playwright/test';
import { E2E_PASSWORD, linkFromLastEmail, newUser, registerViaApi } from './support/fixtures';

test.describe('Autenticação', () => {
  test('cadastro, confirmação de e-mail, sair e entrar de novo', async ({ page }) => {
    const user = newUser();
    await page.goto('/');
    await expect(page).toHaveURL('/entrar');
    await page.getByRole('link', { name: 'Criar conta' }).click();

    await page.getByLabel('Nome completo').fill(user.fullName);
    await page.getByLabel('E-mail').fill(user.email);
    await page.getByLabel('Telefone').fill('(11) 98765-4321');
    await page.getByRole('textbox', { name: 'Senha', exact: true }).fill(user.password);
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await expect(
      page.getByText('É preciso aceitar os termos e a política de privacidade.'),
    ).toBeVisible();
    await page.getByRole('checkbox', { name: /Li e aceito/ }).check();
    await page.getByRole('button', { name: 'Criar conta' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
    const banner = page.getByRole('region', { name: 'Confirmação de e-mail' });
    await expect(banner).toContainText(user.email);

    // Link do e-mail: o token sai da barra de endereço assim que é lido.
    await page.goto(await linkFromLastEmail(user.email, 'confirmar-email'));
    await expect(page.getByRole('heading', { name: 'E-mail confirmado' })).toBeVisible();
    await expect(page).toHaveURL('/confirmar-email');
    await page.getByRole('link', { name: 'Ir para o início' }).click();
    await expect(banner).toBeHidden();

    // Sair encerra a sessão de verdade (recarregar não volta a entrar).
    await page.getByRole('button', { name: 'Menu da conta' }).click();
    await page.getByRole('menuitem', { name: 'Sair' }).click();
    await expect(page).toHaveURL('/entrar');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();

    await page.getByLabel('E-mail').fill(user.email.toUpperCase());
    await page.getByRole('textbox', { name: 'Senha', exact: true }).fill(user.password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
  });

  test('página protegida leva à entrada e volta depois do login', async ({ page }) => {
    const user = await registerViaApi(page);
    await page.context().clearCookies();
    await page.goto('/configuracoes');
    await expect(page).toHaveURL('/entrar?redirect=%2Fconfiguracoes');
    await page.getByLabel('E-mail').fill(user.email);
    await page.getByRole('textbox', { name: 'Senha', exact: true }).fill('senha errada');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos.');
    await page.getByRole('textbox', { name: 'Senha', exact: true }).fill(user.password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL('/configuracoes');
  });

  test('"manter conectado" sobrevive a fechar o navegador; sem ele, não', async ({ browser }) => {
    for (const rememberMe of [true, false]) {
      const context = await browser.newContext();
      const page = await context.newPage();
      const user = await registerViaApi(page);
      await page.context().clearCookies();
      await page.goto('/entrar');
      await page.getByLabel('E-mail').fill(user.email);
      await page.getByRole('textbox', { name: 'Senha', exact: true }).fill(user.password);
      if (rememberMe) await page.getByRole('checkbox', { name: 'Manter conectado' }).check();
      await page.getByRole('button', { name: 'Entrar' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();

      // Reabrir o navegador = só os cookies persistentes (com data de expiração) continuam.
      const persistent = (await context.cookies()).filter((cookie) => cookie.expires > 0);
      const reopened = await browser.newContext();
      await reopened.addCookies(persistent);
      const again = await reopened.newPage();
      await again.goto('/');
      if (rememberMe)
        await expect(again.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
      else await expect(again).toHaveURL('/entrar');
      await context.close();
      await reopened.close();
    }
  });

  test('recuperação de senha por link de uso único', async ({ page }) => {
    const user = await registerViaApi(page);
    await page.context().clearCookies();
    await page.goto('/entrar');
    await page.getByRole('link', { name: 'Esqueci minha senha' }).click();
    // Espera a troca de tela: a de login também tem um campo "E-mail".
    await expect(page.getByRole('heading', { level: 1, name: 'Recuperar senha' })).toBeVisible();
    await page.getByLabel('E-mail').fill(user.email);
    await page.getByRole('button', { name: 'Enviar link' }).click();
    await expect(page.getByRole('heading', { name: 'Verifique seu e-mail' })).toBeVisible();

    const link = await linkFromLastEmail(user.email, 'redefinir-senha');
    await page.goto(link);
    await page.getByLabel('Nova senha').fill('nova frase de teste e2e');
    await page.getByRole('button', { name: 'Salvar nova senha' }).click();
    await expect(page).toHaveURL('/entrar');
    await expect(page.getByText('Senha redefinida. Entre com a nova senha.')).toBeVisible();

    await page.getByLabel('E-mail').fill(user.email);
    await page.getByRole('textbox', { name: 'Senha', exact: true }).fill('nova frase de teste e2e');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();

    // O mesmo link não funciona duas vezes.
    await page.goto(link);
    await page.getByLabel('Nova senha').fill('mais uma frase de teste');
    await page.getByRole('button', { name: 'Salvar nova senha' }).click();
    await expect(page.getByRole('heading', { name: 'Link inválido ou expirado' })).toBeVisible();
  });

  test('perfil, troca de senha e exclusão da conta', async ({ page }) => {
    const user = await registerViaApi(page);
    await page.goto('/configuracoes');

    await page.getByLabel('Nome completo').fill('Nome Atualizado');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Perfil atualizado.')).toBeVisible();
    await page.getByRole('button', { name: 'Menu da conta' }).click();
    await expect(page.getByRole('menu')).toContainText('Nome Atualizado');
    await page.keyboard.press('Escape');

    await page.getByLabel('Senha atual').first().fill(E2E_PASSWORD);
    await page.getByLabel('Nova senha').fill('outra frase de teste e2e');
    await page.getByRole('button', { name: 'Alterar senha' }).click();
    await expect(page.getByText('Senha alterada.', { exact: false })).toBeVisible();

    await page.getByRole('button', { name: 'Excluir minha conta' }).click();
    const dialog = page.getByRole('dialog', { name: 'Excluir conta definitivamente?' });
    await dialog.getByLabel('Senha atual').fill('outra frase de teste e2e');
    await dialog.getByLabel('Digite EXCLUIR para confirmar').fill('EXCLUIR');
    await dialog.getByRole('button', { name: 'Excluir conta' }).click();
    await expect(page).toHaveURL('/entrar');

    await page.getByLabel('E-mail').fill(user.email);
    await page
      .getByRole('textbox', { name: 'Senha', exact: true })
      .fill('outra frase de teste e2e');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos.');
  });
});
