const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY');
    process.exit(1);
}
const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
    // Get last 5 comments
    const { data: comments, error } = await supabase
        .from('Comentarios')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(5);
        
    console.log("Ultimos comentarios:", comments);
}

run();
