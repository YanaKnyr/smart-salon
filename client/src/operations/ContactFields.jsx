import FormField from '../components/FormField.jsx';

export default function ContactFields({ contact, fields, optionalEmail = true }) {
  return (
    <>
      <FormField
        name="firstName"
        label="Ім’я"
        autoComplete="given-name"
        defaultValue={contact?.firstName}
        maxLength={100}
        error={fields.firstName}
      />
      <FormField
        name="lastName"
        label="Прізвище"
        autoComplete="family-name"
        defaultValue={contact?.lastName}
        maxLength={100}
        error={fields.lastName}
      />
      <FormField
        name="phone"
        label="Телефон"
        type="tel"
        autoComplete="tel"
        defaultValue={contact?.phone}
        placeholder="+380"
        error={fields.phone}
      />
      <FormField
        name="email"
        label={optionalEmail ? 'Email (необов’язково)' : 'Email'}
        type="email"
        autoComplete="email"
        defaultValue={contact?.email ?? ''}
        maxLength={255}
        required={!optionalEmail}
        error={fields.email}
      />
    </>
  );
}
