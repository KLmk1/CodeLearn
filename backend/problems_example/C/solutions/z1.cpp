#include <iostream>

using namespace std;

int main()
{
    int x1,x2,x3,kp,ko;
    cin>>x1>>x2>>x3;
    kp=0;
    ko=0;
    if(x1>0) kp++;
    if(x1<0) ko++;
    if(x2>0) kp++;
    if(x2<0) ko++;
    if(x3>0) kp++;
    if(x3<0) ko++;

    cout << kp<<" "<<ko << endl;
    return 0;
}
