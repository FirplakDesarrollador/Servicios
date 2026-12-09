import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

// Clave de servidor: estas rutas no llevan la sesión del usuario a Supabase y las tablas de WhatsApp no aceptan escrituras anónimas.
const db = () => getSupabaseAdmin();
import { exigirSesion } from '@/lib/sesionApi';
import { getNextAssignedAsesor, normalizePhoneNumber } from '@/lib/whatsappAssignment';

export async function POST(request: Request) {
  const rechazo = await exigirSesion(request);
  if (rechazo) return rechazo;

  try {
    const { phone_number, template_name, parameters, template_text, language_code, responsable } = await request.json();
    // Solo llega cuando quien abre la conversación tiene rol MAC
    const autoResponsable: string | null = typeof responsable === 'string' && responsable.trim() ? responsable.trim() : null;

    if (!phone_number || !template_name) {
      return NextResponse.json({ error: 'phone_number and template_name are required' }, { status: 400 });
    }

    // Standardize phone number (57 prefix for Colombian numbers)
    const cleanPhone = normalizePhoneNumber(phone_number);
    const altPhone = cleanPhone.startsWith('57') ? cleanPhone.slice(2) : `57${cleanPhone}`;

    // 1. Find or create chat
    let chat_id;
    let contact_name = 'Unknown';
    
    const { data: existingChats, error: chatError } = await db()
      .from('whatsapp_chats')
      .select('id, contact_name, phone_number, responsable')
      .in('phone_number', [cleanPhone, altPhone]);

    if (chatError) {
      throw chatError;
    }

    if (existingChats && existingChats.length > 0) {
      chat_id = existingChats[0].id;
      contact_name = existingChats[0].contact_name;
      const chatUpdate: Record<string, string> = {};
      if (existingChats[0].phone_number !== cleanPhone) chatUpdate.phone_number = cleanPhone;
      // Un chat existente sin responsable queda asignado a quien lo retoma (rol MAC)
      if (autoResponsable && !existingChats[0].responsable) chatUpdate.responsable = autoResponsable;
      if (Object.keys(chatUpdate).length > 0) {
        await db().from('whatsapp_chats').update(chatUpdate).eq('id', chat_id);
      }
    } else {
      // Outbound initiated chat: assigned to the MAC user who opened it, otherwise unassigned (null)
      const { data: newChat, error: newChatError } = await db()
        .from('whatsapp_chats')
        .insert([{
          phone_number: cleanPhone,
          contact_name: 'Unknown',
          unread_count: 0,
          responsable: autoResponsable
        }])
        .select()
        .single();
      
      if (newChatError) throw newChatError;
      chat_id = newChat.id;
    }

    // 2. Send template via WhatsApp API
    const WA_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const WA_TOKEN = process.env.WHATSAPP_PERMANENT_TOKEN;

    const components = parameters.length > 0 ? [
      {
        type: "body",
        parameters: parameters.map((p: string) => ({
          type: "text",
          text: p
        }))
      }
    ] : [];

    const targetLanguageCode = language_code || (template_name === 'plantilla_despues_de_24_horas' ? 'en' : 'es_CO');

    const waResponse = await fetch(`https://graph.facebook.com/v17.0/${WA_PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${WA_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: cleanPhone,
        type: 'template',
        template: {
          name: template_name,
          language: {
            code: targetLanguageCode
          },
          components: components
        },
      }),
    });

    const waData = await waResponse.json();

    if (!waResponse.ok) {
      console.error('WhatsApp API Template Error:', waData);
      return NextResponse.json({ error: 'Failed to send WhatsApp template', details: waData }, { status: 500 });
    }

    const wam_id = waData.messages?.[0]?.id;

    // 3. Save message to Supabase
    const { data: message, error: messageError } = await db()
      .from('whatsapp_messages')
      .insert([
        {
          chat_id,
          wam_id,
          text_body: template_text, // We save the rendered text so it shows in the UI
          sender: 'me',
          status: 'sent',
        }
      ])
      .select()
      .single();

    if (messageError) {
      console.error('Error saving template message to Supabase:', messageError);
    }

    // 4. Update chat last_message and time
    await db()
      .from('whatsapp_chats')
      .update({
        last_message: 'Plantilla enviada',
        last_message_time: new Date().toISOString()
      })
      .eq('id', chat_id);

    return NextResponse.json({ success: true, message, chat_id });
  } catch (error: any) {
    console.error('Error in whatsapp send-template API:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
