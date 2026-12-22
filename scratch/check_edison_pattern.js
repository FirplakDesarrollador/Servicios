const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
}
const supabase = createClient(supabaseUrl, serviceKey);

async function checkEdison() {
    // Check Edison user info
    const { data: user } = await supabase.from('Usuarios').select('*').eq('id', 59).single();
    console.log("Edison user info:", user);

    // Check Edison's services
    const { data: edisonServices } = await supabase
        .from('Servicios')
        .select('id, consecutivo, tipo_de_servicio, canal_de_venta, creado_desde, created_at')
        .eq('comercial_id', 59)
        .order('id', { ascending: false })
        .limit(10);
    console.log("Edison's last 10 services:", edisonServices);

    // Check how many services from Edison had comments with attachments vs without attachments
    for (const s of edisonServices) {
        const { data: c } = await supabase.from('Comentarios').select('id, contenido, documentos').eq('servicio_id', s.id);
        console.log(`Service ${s.consecutivo} (${s.tipo_de_servicio}):`, c);
    }
}

checkEdison();
