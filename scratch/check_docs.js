const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY');
    process.exit(1);
}
const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
    const { data: servicios, error: errServicios } = await supabase
        .from('Servicios')
        .select('id')
        .eq('consecutivo', 'FEdiPorInst54568');
        
    if (errServicios) {
        console.error('Error fetching servicio:', errServicios);
        return;
    }
    
    if (servicios.length > 0) {
        const id = servicios[0].id;
        console.log("Servicio ID:", id);
        
        const { data: comentarios, error: errComentarios } = await supabase
            .from('Comentarios')
            .select('*')
            .eq('servicio_id', id);
            
        console.log("Comentarios para este servicio:", JSON.stringify(comentarios, null, 2));
    }
}

run();
