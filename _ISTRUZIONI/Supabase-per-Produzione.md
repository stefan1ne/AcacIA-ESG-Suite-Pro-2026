Usa l’output come SUPABASE_JWT_SECRET, poi rigenera le due JWT così:

node -e "
const jwt=require('jsonwebtoken');
const secret=process.env.SUPABASE_JWT_SECRET;
console.log('ANON:', jwt.sign({role:'anon',iss:'supabase'}, secret));
console.log('SERVICE:', jwt.sign({role:'service_role',iss:'supabase'}, secret));
"
