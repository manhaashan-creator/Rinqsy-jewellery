const mongoose=require('mongoose');
module.exports=mongoose.model('User',new mongoose.Schema({name:{type:String,required:true,trim:true},email:{type:String,required:true,unique:true,lowercase:true},password:{type:String,required:true},role:{type:String,enum:['customer','admin'],default:'customer'}},{timestamps:true}));
