const token = process.env.WHATSAPP_PERMANENT_TOKEN;
if (!token) {
  console.error('Falta WHATSAPP_PERMANENT_TOKEN');
  process.exit(1);
}
const phoneId = "1248348921691642";
const to = "573175451466";

fetch(`https://graph.facebook.com/v17.0/${phoneId}/messages`, {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    messaging_product: "whatsapp",
    to: to,
    type: "template",
    template: {
      name: "apertura_inicial",
      language: {
        code: "es_CO"
      },
      components: [
        {
          type: "body",
          parameters: [
            {
              type: "text",
              text: "mayerle"
            }
          ]
        }
      ]
    }
  })
})
.then(r => r.json())
.then(data => console.log("Response:", JSON.stringify(data, null, 2)))
.catch(console.error);
