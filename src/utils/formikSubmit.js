// Formik v2.4.9's own submitForm()/handleSubmit() never touches any field when validation fails
// on submit (confirmed by reading node_modules/formik's source directly - the failure branch only
// dispatches SUBMIT_FAILURE, it never calls setTouched). Every form in this app shows an error as
// `touched[field] ? errors[field] : undefined`, so a required field the user never manually
// interacted with (a dropdown they skipped, a file upload they forgot) stays untouched forever -
// its error exists in `errors` but is never displayed anywhere, and tapping Submit just silently
// does nothing. Call this from the Submit button instead of formik.handleSubmit directly so a
// failed validation always marks every errored field touched, surfacing the error for the first
// time the user taps Submit instead of only after they happen to blur that exact field.
export async function submitFormikTouchingErrors(formik) {
  const validationErrors = await formik.validateForm();
  if (Object.keys(validationErrors).length > 0) {
    formik.setTouched(
      Object.keys(validationErrors).reduce(
        (acc, key) => {
          acc[key] = true;
          return acc;
        },
        { ...formik.touched },
      ),
      false,
    );
    return;
  }
  formik.handleSubmit();
}
