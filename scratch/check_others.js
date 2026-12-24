const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY');
    process.exit(1);
}
const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
    // Get last 5 services NOT created by Edison
    const { data: servicios, error } = await supabase
        .from('Servicios')
        .select('id, consecutivo')
        .neq('comercial_id', 59)
        .order('id', { ascending: false })
        .limit(5);
        
    console.log("Servicios de Otros:", servicios);
    
    for (const s of servicios) {
        const { data: comments } = await supabase
            .from('Comentarios')
            .select('id, contenido, documentos')
            .eq('servicio_id', s.id);
            
        console.log(`Comentarios para ${s.consecutivo}:`, comments.length);
    }
}

run();
