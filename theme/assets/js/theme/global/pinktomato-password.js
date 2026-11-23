// Password rules for the shop: at least 8 characters, at least one number and at least one symbol.
// Shown as a live checklist on Create account (beside Confirm Password) and on the "choose a new
// password" page (BigCommerce's reset link). The form is not sent until every rule is met.
// The forgot-password code flow (pinktomato-verify.js) and the admin worker use the same rules.
export const PASSWORD_RULES = [
    { id: 'len', label: 'At least 8 characters', test: (v) => v.length >= 8 },
    { id: 'num', label: 'At least one number (0-9)', test: (v) => /\d/.test(v) },
    { id: 'sym', label: 'At least one symbol (! @ # $)', test: (v) => /[^A-Za-z0-9\s]/.test(v) },
];

export const passwordOk = (v) => PASSWORD_RULES.every((r) => r.test(String(v || '')));

export function rulesListHtml() {
    return `<ul class="pt-pass-rules" aria-live="polite">${PASSWORD_RULES.map((r) => `<li data-rule="${r.id}">${r.label}</li>`).join('')}</ul>`;
}

export function paintRules(list, value) {
    PASSWORD_RULES.forEach((r) => {
        const li = list.querySelector(`[data-rule="${r.id}"]`);
        if (li) li.classList.toggle('is-met', r.test(String(value || '')));
    });
}

function attach(form, input, confirm) {
    if (!form || !input || input.dataset.ptRules) return;
    input.dataset.ptRules = '1';
    input.setAttribute('minlength', '8');

    const cell = document.createElement('div');
    cell.className = 'pt-pass-cell';
    cell.innerHTML = `<p class="pt-pass-title">Your password needs</p>${rulesListHtml()}`;
    const ul = cell.querySelector('.pt-pass-rules');
    if (confirm) ul.insertAdjacentHTML('beforeend', '<li data-rule="same">Both passwords match</li>');

    // Create account: the checklist sits in the grid right after Confirm Password, so it lines up beside it.
    // Elsewhere: under the password box.
    const confirmField = confirm && (confirm.closest('.form-field, .auth-field') || confirm.parentNode);
    if (confirmField && confirmField.parentNode) {
        confirmField.parentNode.insertBefore(cell, confirmField.nextSibling);
    } else {
        const field = input.closest('.form-field, .auth-field') || input.parentNode;
        field.appendChild(cell);
    }

    const matches = () => !confirm || (confirm.value.length > 0 && confirm.value === input.value);
    const update = () => {
        paintRules(ul, input.value);
        const same = ul.querySelector('[data-rule="same"]');
        if (same) same.classList.toggle('is-met', matches());
        if (passwordOk(input.value) && matches()) ul.classList.remove('is-warning');
    };
    input.addEventListener('input', update);
    if (confirm) confirm.addEventListener('input', update);
    update();

    // Runs before BigCommerce's checks and the email-code step (capture phase).
    form.addEventListener('submit', (event) => {
        if (passwordOk(input.value) && matches()) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        ul.classList.remove('shake');
        ul.getBoundingClientRect();
        ul.classList.add('shake', 'is-warning');
        (passwordOk(input.value) ? confirm : input).focus();
        cell.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, true);
}

export default function pinkTomatoPassword() {
    const signup = document.querySelector('form[data-create-account-form]');
    if (signup) {
        attach(signup, signup.querySelector('[data-field-type="Password"]'), signup.querySelector('[data-field-type="ConfirmPassword"]'));
    }
    const reset = document.querySelector('form.new-password-form');
    if (reset) attach(reset, reset.querySelector('input[name="password"]'), reset.querySelector('input[name="password_confirm"]'));
}
