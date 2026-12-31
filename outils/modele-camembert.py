# Fabrique le modèle de langue de Virgule à partir de camembert-base (Inria, licence MIT) :
#   python outils/modele-camembert.py model.onnx camembert-virgule.onnx      (pip install onnx==1.24.0)
# `model.onnx` : https://huggingface.co/Xenova/camembert-base, version c74ca76d, onnx/model.onnx
# (SHA-256 cebea6d07c51e2834d1eec76cce1257023c18a3d7b319499e4c835561288512e).
# Avec un modèle entraîné à trouver les fautes (même réseau, plus les têtes « faute » et « geste ») :
#   python outils/modele-camembert.py model.onnx sortie.onnx modele.safetensors gestes.json   (pip install safetensors)
# Le fichier obtenu est publié à part dans le dépôt (« modele-2 » depuis la version 1.10) ; son empreinte est dans src-tauri/src/modele.rs.
#
# Poids rangés en 8 bits (une échelle par sortie), reconstitués en virgule flottante au chargement
# (ONNX Runtime replie Cast + Mul). La tête ne calcule que les places demandées (« positions »).
import sys,os,numpy as np,onnx
from onnx import helper as h,numpy_helper as nh,TensorProto as TP
src,dst=sys.argv[1:3];m=onnx.load(src);g=m.graph;I={i.name:i for i in g.initializer};EMB="roberta.embeddings.word_embeddings.weight"
TETES={}
if len(sys.argv)>3:  # poids entraînés à la place de ceux d'origine ; les matrices sont transposées dans le graphe
    import json;from safetensors.numpy import load_file
    P=load_file(sys.argv[3]);noms={n.input[1]:"lm."+n.name[1:].replace("/MatMul","").replace("/",".")+".weight" for n in g.node if n.op_type=="MatMul" and n.input[1] in I}
    for i in g.initializer:
        w=P[noms[i.name]].T if i.name in noms else P["lm."+i.name];assert list(w.shape)==list(i.dims),i.name;i.CopyFrom(nh.from_array(np.ascontiguousarray(w).astype(np.float32),i.name))
    assert np.array_equal(P["lm.lm_head.decoder.weight"],P["lm."+EMB]) and np.array_equal(P["lm.lm_head.decoder.bias"],P["lm.lm_head.bias"])
    TETES={"fautes":("faute","Sigmoid"),"gestes":("geste","Softmax")};GESTES=json.load(open(sys.argv[4],encoding="utf8"));assert len(GESTES)==P["geste.weight"].shape[0]
def code(w,axe):  # échelle par ligne de sortie
    e=np.maximum(np.abs(w).max(axe,keepdims=True),1e-9)/127;return np.rint(w/e).astype(np.int8),e.astype(np.float32)
neufs,sortir,init,n0=[],set(),[],0
def range_(nom,w,axe):
    q,e=code(w,axe);init.extend([nh.from_array(q,nom+"_q"),nh.from_array(e,nom+"_e")]);neufs.extend([h.make_node("Cast",[nom+"_q"],[nom+"_f"],to=TP.FLOAT),h.make_node("Mul",[nom+"_f",nom+"_e"],[nom+"_w"])]);sortir.add(nom);return nom+"_w"
w=nh.to_array(I[EMB]);V=w.shape[0];q,e=code(w,1);init+=[nh.from_array(q,"mots_q"),nh.from_array(e,"mots_e")];sortir.add(EMB)
neufs+=[h.make_node("Cast",["mots_q"],["t1"],to=TP.FLOAT),h.make_node("Mul",["t1","mots_e"],["t2"]),h.make_node("Transpose",["t2"],["mots_t"],perm=[1,0])]
for n in g.node:
    if n.op_type=="Gather" and n.input[0]==EMB:
        neufs+=[h.make_node("Gather",["mots_q","input_ids"],["m1"],axis=0),h.make_node("Cast",["m1"],["m2"],to=TP.FLOAT),h.make_node("Gather",["mots_e","input_ids"],["m3"],axis=0),h.make_node("Mul",["m2","m3"],list(n.output))]
    elif n.op_type=="Transpose" and n.input[0]==EMB:pass
    elif n.name=="/lm_head/decoder/MatMul":n.input[1]="mots_t";neufs.append(n)
    elif n.op_type=="MatMul" and n.input[1] in I:n.input[1]=range_(n.input[1],nh.to_array(I[n.input[1]]),0);neufs.append(n);n0+=1
    else:neufs.append(n)
k=next(i for i,n in enumerate(neufs) if n.name.startswith("/lm_head/dense"));t=neufs[k];e=t.input[0];t.input[0]="places_choisies";neufs.insert(k,h.make_node("Gather",[e,"positions"],["places_choisies"],axis=1))
sorties=[h.make_tensor_value_info("logits",TP.FLOAT,[1,"places",V])]
for nom,(t,f) in TETES.items():  # probabilité d'une faute, et de chaque geste, aux mêmes places
    init+=[nh.from_array(P[t+".weight"].T.astype(np.float32),t+"_w"),nh.from_array(P[t+".bias"].astype(np.float32),t+"_b")]
    neufs+=[h.make_node("MatMul",["places_choisies",t+"_w"],[t+"_1"]),h.make_node("Add",[t+"_1",t+"_b"],[t+"_2"]),h.make_node(f,[t+"_2"],[nom],**({"axis":2} if f=="Softmax" else {}))]
    sorties.append(h.make_tensor_value_info(nom,TP.FLOAT,[1,"places",P[t+".bias"].shape[0]]))
G=h.make_graph(neufs,"camembert-virgule",list(g.input)+[h.make_tensor_value_info("positions",TP.INT64,["places"])],sorties,[i for i in g.initializer if i.name not in sortir]+init)
M=h.make_model(G,opset_imports=[h.make_opsetid("",11)],producer_name="virgule");M.ir_version=8
if TETES:h.set_model_props(M,{"gestes":json.dumps([[x["geste"],x["mot"]] for x in GESTES],ensure_ascii=False)})  # l'ordre des gestes voyage avec le modèle
onnx.checker.check_model(M);onnx.save(M,dst);print(n0,"matrices",round(os.path.getsize(dst)/1e6,1),"Mo")
